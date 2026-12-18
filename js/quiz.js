// Chaque réponse devient un critère vérifiable sur les données : le résultat dit « X critères sur Y » et lesquels, sans pourcentage inventé.
const POOL = filterMasters();
/** Médiane d'une liste de valeurs ; les valeurs absentes sont ignorées. */
const med = (a) => {
  a = a.filter((x) => x != null).sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
};
const medTaux = med(POOL.map((m) => taux(m)));
const medPlaces = med(POOL.map((m) => sessionOf(m).places));
const medIns = med(POOL.map((m) => insVal(m, 18, 'insertion')));
const admitted = (m, k) => YEARS.some((y) => (m.sessions[y]?.admisOrigines?.[k] ?? 0) > 0);

// Chaque réponse devient un critère { label, test, pre?, part? } ; plusieurs réponses à une même question se combinent par « ou ».
const OVERSEAS =
  /\b(italie|espagne|allemagne|belgique|suisse|royaume-uni|portugal|roumanie|pologne|irlande|canada|maroc|tunisie|liban|japon|chine|etats-unis)\b/i;
const grp = (g) => ({
  pre: 'Groupe',
  part: `« ${GROUPES[g]} »`,
  label: `Groupe « ${GROUPES[g]} »`,
  test: (m) => m.groupe === g,
});
const regionCrit = (r) => ({ pre: 'Située en', part: r, label: `Située en ${r}`, test: (m) => m.region === r });
const mentionsOf = () =>
  [
    ...new Set(POOL.filter((m) => !pick.groupe?.length || pick.groupe.some((g) => g.test(m))).map((m) => m.mention)),
  ].sort((a, b) => mentionLabel(a).localeCompare(mentionLabel(b), 'fr'));
const pick = {}; // critères choisis par question (id → critères non nuls)

// id, question, type ('opts' : liste de [libellé, critère | null], 'map' : carte des régions), multi
const QUESTIONS = [
  {
    id: 'groupe',
    q: 'Qu’est-ce qui t’attire le plus ?',
    multi: true,
    opts: () => [
      ['Créer avec le numérique, le design, l’image et le son', grp('numerique')],
      ['Pratiquer et créer des œuvres (arts plastiques, mode…)', grp('arts')],
      ['La scène, la musique, le mouvement', grp('spectacle')],
      ['Les textes, les langues, le langage', grp('lettres')],
      ['Le patrimoine et les métiers de la culture', grp('patrimoine')],
      ['Je ne sais pas encore', null],
    ],
  },
  {
    id: 'mention',
    q: 'Plus précisément, quelle mention ?',
    multi: true,
    skip: () => !pick.groupe?.length,
    opts: () => [
      ...mentionsOf().map((k) => [
        mentionLabel(k),
        {
          pre: 'Mention',
          part: `« ${mentionLabel(k)} »`,
          label: `Mention « ${mentionLabel(k)} »`,
          test: (m) => m.mention === k,
        },
      ]),
      ['Toutes ces mentions me vont', null],
    ],
  },
  {
    id: 'origine',
    q: 'Quelle est ta formation actuelle ?',
    opts: () => [
      [
        'BUT (MMI, Information-Communication, autre…)',
        { label: 'A admis des titulaires de BUT', test: (m) => admitted(m, 'but') },
      ],
      [
        'Licence générale (lettres, langues, arts, sciences humaines…)',
        { label: 'A admis des titulaires de licence générale', test: (m) => admitted(m, 'lg3') },
      ],
      [
        'Licence professionnelle',
        { label: 'A admis des titulaires de licence professionnelle', test: (m) => admitted(m, 'lp3') },
      ],
      [
        'Déjà en Master (réorientation)',
        { label: 'A admis des personnes déjà en Master', test: (m) => admitted(m, 'master') },
      ],
      [
        'Reprise d’études ou année sans formation',
        { label: 'A admis des personnes non inscrites l’année précédente', test: (m) => admitted(m, 'nonInscrit') },
      ],
      [
        'Autre : BTS, prépa, école d’art ou de design, diplôme étranger…',
        { label: 'A admis des personnes de la catégorie « autres » de Mon Master', test: (m) => admitted(m, 'autre') },
      ],
      ['Je préfère ne pas répondre', null],
    ],
  },
  {
    id: 'alt',
    q: 'L’alternance, pour toi c’est…',
    opts: () => [
      ['Indispensable', { label: 'Propose l’alternance', test: (m) => m.alternance }],
      ['Un plus', { label: 'Propose l’alternance', test: (m) => m.alternance }],
      ['Pas important', null],
    ],
  },
  {
    id: 'region',
    q: 'Où aimerais-tu étudier ?',
    multi: true,
    map: true,
    opts: () => [
      ['La Réunion', regionCrit('La Réunion')],
      [
        'À l’étranger (site partenaire)',
        {
          pre: 'Site',
          part: 'à l’étranger',
          label: 'A un site de formation à l’étranger',
          test: (m) => OVERSEAS.test(m.lieux ?? ''),
        },
      ],
      ['Peu importe', null],
    ],
  },
  {
    id: 'taille',
    q: 'Tu préfères une promotion…',
    opts: () => [
      [
        'Petite, pour un suivi proche',
        {
          label: `Moins de ${medPlaces} places`,
          test: (m) => sessionOf(m).places != null && sessionOf(m).places < medPlaces,
        },
      ],
      [
        'Grande, pour un réseau plus large',
        {
          label: `${medPlaces} places ou plus`,
          test: (m) => sessionOf(m).places != null && sessionOf(m).places >= medPlaces,
        },
      ],
      ['Peu importe', null],
    ],
  },
  {
    id: 'insertion',
    q: 'Et l’insertion professionnelle ?',
    opts: () => [
      [
        'Je privilégie les disciplines où l’on s’insère le mieux',
        {
          label: `Insertion à 18 mois de la discipline au-dessus de la médiane (${dec(medIns)} %)`,
          test: (m) => insVal(m, 18, 'insertion') != null && insVal(m, 18, 'insertion') >= medIns,
        },
      ],
      ['Ça compte, mais ce n’est pas décisif', null],
    ],
  },
  {
    id: 'selectif',
    q: 'Côté sélectivité, tu…',
    opts: () => [
      [
        'Vises les Masters les plus demandés',
        {
          label: `Taux d’accès sous la médiane (${dec(medTaux)} %)`,
          test: (m) => taux(m) != null && taux(m) < medTaux,
        },
      ],
      [
        'Préfères maximiser tes chances',
        {
          label: `Taux d’accès au-dessus de la médiane (${dec(medTaux)} %)`,
          test: (m) => taux(m) != null && taux(m) >= medTaux,
        },
      ],
      ['N’as pas de préférence', null],
    ],
  },
];
const answers = {}; // id → [clés choisies] (indices de réponse, ou noms de région pour la carte)
let step = 0;
const active = () => QUESTIONS.filter((q) => !q.skip?.());
const critOf = (q) => {
  // critère unique issu des réponses d'une question
  const opts = q.opts(),
    regs = q.map ? (answers[q.id] ?? []).filter((k) => typeof k === 'string').map(regionCrit) : [];
  const cs = [
    ...(answers[q.id] ?? [])
      .filter((k) => typeof k === 'number')
      .map((i) => opts[i]?.[1])
      .filter(Boolean),
    ...regs,
  ];
  if (cs.length < 2) return cs[0];
  return { label: `${cs[0].pre} ${cs.map((c) => c.part).join(' ou ')}`, test: (m) => cs.some((c) => c.test(m)) };
};
const refresh = () => {
  pick.groupe = (answers.groupe ?? []).map((i) => QUESTIONS[0].opts()[i][1]).filter(Boolean); // d'abord : la liste des mentions en dépend
};

function score() {
  const crit = active().map(critOf).filter(Boolean);
  return POOL.map((m) => {
    const ok = crit.filter((c) => c.test(m));
    return {
      m,
      ok: ok.map((c) => c.label),
      ko: crit.filter((c) => !c.test(m)).map((c) => c.label),
      n: ok.length,
      total: crit.length,
    };
  }).sort((a, b) => b.n - a.n || (taux(b.m) ?? 0) - (taux(a.m) ?? 0));
}

/** Carte simplifiée des régions (js/regions-map.js) : un clic ajoute ou retire une région. */
function regionMap(sel) {
  const { w, h, regions: rs } = window.REGIONS_MAP;
  return `<div class="regmap"><svg viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" role="group" aria-label="Régions de France métropolitaine">
    ${rs.map((r) => `<path d="${r.d}" data-r="${esc(r.nom)}" role="button" tabindex="0" aria-pressed="${sel.includes(r.nom)}" aria-label="${esc(r.nom)}"><title>${esc(r.nom)}</title></path>`).join('')}</svg></div>
    <p class="muted" aria-live="polite">${sel.some((k) => typeof k === 'string') ? `Régions choisies : ${sel.filter((k) => typeof k === 'string').join(', ')}` : 'Clique sur une ou plusieurs régions.'}</p>`;
}

function render() {
  const el = $('#quiz'),
    qs = active();
  if (step < qs.length) {
    const q = qs[step],
      opts = q.opts(),
      sel = answers[q.id] ?? [];
    el.innerHTML = `
      <div class="col gap-8"><p class="eyebrow">Question ${step + 1} sur ${qs.length}</p><div class="progress"><i style="--p:${((step + 1) / qs.length) * 100}%"></i></div></div>
      <h1 class="fs-32" tabindex="-1">${q.q}</h1>
      ${q.multi ? '<p class="muted m-0">Plusieurs réponses possibles.</p>' : ''}
      ${q.map ? regionMap(sel) : ''}
      <div class="opts${opts.length > 8 ? ' long' : ''}">${opts.map(([l], i) => `<button class="opt" data-a="${i}" aria-pressed="${sel.includes(i)}">${esc(l)}</button>`).join('')}</div>
      <div class="row between">
        <button class="btn" id="prev" ${step ? '' : 'disabled'}>← Précédent</button>
        <a href="carte.html">Passer le quiz</a>
        <button class="btn p" id="next" ${sel.length ? '' : 'disabled'}>${step === qs.length - 1 ? 'Voir mes résultats' : 'Suivant →'}</button>
      </div>`;
    return;
  }
  const res = score().slice(0, 3);
  el.innerHTML = `
    <div><p class="eyebrow">Résultats du quiz</p><h1 class="fs-34" tabindex="-1">Les 3 Masters qui te ressemblent</h1>
    <p class="muted mt-8">Classement par nombre de critères remplis parmi ceux que tu as choisis, à égalité par taux d’accès. Ce n’est pas une probabilité d’admission.</p></div>
    ${res
      .map(({ m, ok, ko, n, total }) =>
        card(
          m,
          `<div class="row gap-10"><span class="score">${total ? `${n} critère${n > 1 ? 's' : ''} sur ${total}` : 'Aucun critère choisi'}</span></div>
      <ul class="yn-list">${ok.map((w) => `<li><span class="yn y">Oui</span>${esc(w)}</li>`).join('')}${ko.map((w) => `<li><span class="yn n">Non</span><span class="muted">${esc(w)}</span></li>`).join('')}</ul>
      <a href="carte.html#${encodeURIComponent((m.ville || lieuVille(m)) + '/' + m.ifc)}">Voir sur la carte →</a>`,
          2,
        ),
      )
      .join('')}
    <div class="row"><button class="btn" id="again">Refaire le quiz</button><a class="btn p" href="formations.html">Voir toutes les formations</a></div>`;
  syncButtons();
}

const toggle = (q, k) => {
  const opts = q.opts(),
    cur = answers[q.id] ?? [],
    none = typeof k === 'number' && !opts[k][1]; // « peu importe » : réponse exclusive
  if (!q.multi) answers[q.id] = [k];
  else if (none) answers[q.id] = cur.includes(k) ? [] : [k];
  else
    answers[q.id] = cur.includes(k)
      ? cur.filter((x) => x !== k)
      : [...cur.filter((x) => typeof x !== 'number' || opts[x][1]), k];
  if (q.id === 'groupe') delete answers.mention; // la liste des mentions dépend du domaine choisi
  refresh();
};
$('#quiz').addEventListener('click', (e) => {
  const qs = active(),
    q = qs[step],
    a = e.target.closest('[data-a]'),
    r = e.target.closest('[data-r]');
  if (q && a) {
    toggle(q, +a.dataset.a);
    render();
  }
  if (q && r) {
    toggle(q, r.dataset.r);
    render();
  }
  // Le contenu est remplacé : le focus va au titre de la nouvelle question (lecteur d'écran, clavier).
  if (e.target.closest('#next')) {
    step++;
    render();
    scrollTo(0, 0);
    $('#quiz h1').focus();
  }
  if (e.target.closest('#prev')) {
    step--;
    render();
    $('#quiz h1').focus();
  }
  if (e.target.closest('#again')) {
    for (const k in answers) delete answers[k];
    refresh();
    step = 0;
    render();
  }
});
$('#quiz').addEventListener('keydown', (e) => {
  const r = e.target.closest?.('[data-r]');
  if (r && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    r.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
});
refresh();
render();
