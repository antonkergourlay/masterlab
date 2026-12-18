/* Graphiques ECharts de la fiche formation (vendor/echarts, global `echarts`).
   Une valeur absente reste null : elle s'affiche « n.d. » et n'est jamais dessinée comme un 0. */

const CHART_FONT = "'DM Sans', system-ui, sans-serif";
const CHART_INK = '#4A2545';
const CHART_GREY = '#E6DDE3';
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Somme de valeurs dont certaines peuvent manquer : null seulement si toutes manquent
const sumKnown = (...values) =>
  values.every((x) => x == null) ? null : values.reduce((total, x) => total + (x ?? 0), 0);

/** Origines regroupées comme sur toute la fiche : BUT, Licence (générale + pro), Master, Autres. */
function originGroups(origins, butValue) {
  return [
    { name: 'BUT', value: butValue ?? null, color: '#FF5722' },
    { name: 'Licence', value: sumKnown(origins.lg3, origins.lp3), color: '#4A2545' },
    { name: 'Master', value: origins.master ?? null, color: '#FFAB91' },
    { name: 'Autres', value: sumKnown(origins.autre, origins.nonInscrit), color: '#C9B6C4' },
  ];
}

/** Crée le graphique et le redessine quand son conteneur change de largeur.
    La description lue par les lecteurs d'écran est l'aria-label français du conteneur, pas celle générée par ECharts. */
function mountChart(el, draw) {
  const description = el.getAttribute('aria-label');
  const chart = echarts.init(el, null, { renderer: 'svg' });
  // Attribut non standard posé par ECharts, refusé par le validateur W3C : inutile ici, on garde `chart`
  el.removeAttribute('_echarts_instance_');
  chart.setOption({ aria: { enabled: true, label: { description } } });
  draw(chart);
  new ResizeObserver(() => {
    chart.resize();
    draw(chart);
  }).observe(el);
  return chart;
}

const baseOption = () => ({
  animation: !REDUCED_MOTION,
  textStyle: { fontFamily: CHART_FONT, color: CHART_INK },
});

/** Taux d'accès : anneau à deux parts (avec et sans proposition), taux écrit au centre. */
function drawAccessRate(el, session) {
  const proposals = session.propositionsPP;
  const others = session.candidatsPP - proposals;
  mountChart(el, (chart) =>
    chart.setOption({
      ...baseOption(),
      tooltip: {
        trigger: 'item',
        formatter: (item) => `${item.name} : ${fmt(item.value)} candidat${item.value > 1 ? 's' : ''}`,
      },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: 'middle',
          style: {
            text: pc(session.tauxProposition),
            font: `800 24px ${CHART_FONT}`,
            fill: '#D2400F',
          },
        },
      ],
      series: [
        {
          type: 'pie',
          radius: ['62%', '88%'],
          padAngle: 3,
          startAngle: 90,
          itemStyle: { borderRadius: 6 },
          label: { show: false },
          data: [
            { name: 'Avec proposition', value: proposals, itemStyle: { color: '#FF5722' } },
            { name: 'Sans proposition', value: others, itemStyle: { color: CHART_GREY } },
          ],
        },
      ],
    }),
  );
}

/** Candidats par session, empilés par origine. Coins arrondis en haut de chaque barre seulement. */
function drawCandidatesBySession(el, master, years) {
  const groups = originGroups({}, null).map((group, index) => ({
    ...group,
    values: years.map((year) => {
      const session = master.sessions[year];
      return originGroups(session.origines || {}, session.candidatsBUT)[index].value;
    }),
  }));
  const topIndexes = years.map((_, i) => groups.map((group) => group.values[i]).findLastIndex((v) => v > 0));
  mountChart(el, (chart) =>
    chart.setOption({
      ...baseOption(),
      grid: { left: 44, right: 8, top: 12, bottom: 28 },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (items) => {
          const i = items[0].dataIndex;
          const lines = groups.map((group) => `${group.name} : <b>${fmt(group.values[i])}</b>`);
          return `Session ${years[i]}<br>${lines.join('<br>')}<br>Total : <b>${fmt(master.sessions[years[i]].candidatsPP)}</b>`;
        },
      },
      xAxis: { type: 'category', data: years.map(String), axisTick: { show: false } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: '#EFE8ED' } } },
      series: groups.map((group, groupIndex) => ({
        name: group.name,
        type: 'bar',
        stack: 'candidats',
        barWidth: '50%',
        emphasis: { focus: 'series' },
        itemStyle: { color: group.color },
        data: group.values.map((value, i) => ({
          value,
          itemStyle: groupIndex === topIndexes[i] ? { borderRadius: [6, 6, 0, 0] } : {},
        })),
      })),
    }),
  );
}

/** Places de l'hémicycle : exactement un point par personne, rangés de gauche à droite. */
function hemicycleSeats(count, geometry) {
  let best = null;
  for (let rows = 1; rows <= 14; rows++) {
    const gap = (geometry.outer - geometry.inner) / rows;
    const radii = Array.from({ length: rows }, (_, i) => geometry.inner + (i + 0.5) * gap);
    const step = (Math.PI * radii.reduce((total, r) => total + r, 0)) / count;
    const score = Math.abs(step - gap);
    if (!best || score < best.score) best = { score, radii, gap, step };
  }
  // Répartition des points entre les rangées, proportionnelle à leur longueur (plus forts restes)
  const radiusSum = best.radii.reduce((total, r) => total + r, 0);
  const exact = best.radii.map((r) => (count * r) / radiusSum);
  const perRow = exact.map(Math.floor);
  exact
    .map((x, i) => [x - Math.floor(x), i])
    .sort((a, b) => b[0] - a[0])
    .slice(0, count - perRow.reduce((total, n) => total + n, 0))
    .forEach(([, i]) => perRow[i]++);
  const seats = [];
  best.radii.forEach((radius, row) => {
    for (let j = 0; j < perRow[row]; j++) {
      const angle = Math.PI - ((j + 0.5) * Math.PI) / perRow[row];
      seats.push({ angle, x: geometry.cx + Math.cos(angle) * radius, y: geometry.cy - Math.sin(angle) * radius });
    }
  });
  seats.sort((a, b) => b.angle - a.angle);
  return { seats, dotRadius: Math.min(best.gap, best.step) * 0.42 };
}

/** Origine des admis : hémicycle (un point = une personne) ou demi-anneau, avec transition au clic. */
function drawAdmittedOrigins(el, groups, buttons) {
  const known = groups.filter((group) => group.value != null);
  const total = known.reduce((sum, group) => sum + group.value, 0);
  const data = known.map((group) => ({ name: group.name, value: group.value, itemStyle: { color: group.color } }));
  let view = 'seats';

  function draw(chart) {
    const width = chart.getWidth();
    const height = chart.getHeight();
    const outer = Math.min(width / 2 - 8, height - 34);
    const geometry = { cx: width / 2, cy: height - 18, inner: outer * 0.42, outer };
    const common = {
      id: 'origines',
      data,
      universalTransition: { enabled: true },
      animationDurationUpdate: 900,
    };
    let series;
    if (view === 'pie') {
      series = {
        ...common,
        type: 'pie',
        center: [geometry.cx, geometry.cy],
        radius: [geometry.inner, geometry.outer],
        startAngle: 180,
        endAngle: 0,
        padAngle: 2,
        itemStyle: { borderRadius: 5 },
        label: { show: false },
      };
    } else {
      const { seats, dotRadius } = hemicycleSeats(total, geometry);
      const starts = [];
      data.reduce((start, item) => (starts.push(start), start + item.value), 0);
      series = {
        ...common,
        type: 'custom',
        coordinateSystem: 'none',
        renderItem: (params) => ({
          type: 'group',
          children: seats
            .slice(starts[params.dataIndex], starts[params.dataIndex] + data[params.dataIndex].value)
            .map((seat) => ({
              type: 'circle',
              shape: { cx: seat.x, cy: seat.y, r: dotRadius },
              style: { fill: data[params.dataIndex].itemStyle.color },
            })),
        }),
      };
    }
    chart.setOption({
      ...baseOption(),
      tooltip: {
        trigger: 'item',
        formatter: (item) =>
          `${item.name} : ${fmt(item.data.value)} personne${item.data.value > 1 ? 's' : ''} (${Math.round((item.data.value / total) * 100)} %)`,
      },
      graphic: [
        {
          id: 'total',
          type: 'text',
          x: geometry.cx,
          y: geometry.cy - 40,
          style: {
            text: `${fmt(total)}\npersonne${total > 1 ? 's' : ''}`,
            textAlign: 'center',
            font: `600 16px ${CHART_FONT}`,
            fill: CHART_INK,
          },
        },
      ],
      series: [series],
    });
  }

  const chart = mountChart(el, draw);
  buttons.forEach((button) =>
    button.addEventListener('click', () => {
      view = button.dataset.view;
      buttons.forEach((other) => other.setAttribute('aria-pressed', other === button));
      draw(chart);
    }),
  );
}
