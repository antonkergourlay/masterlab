const m = byId(params.get('id'));
if (m) showFiche(m);
else showMissing();

/** Identifiant absent ou inconnu (lien ancien, faute de frappe) : on le dit, sans afficher une autre formation à la place. */
function showMissing() {
  document.title = 'Formation introuvable · Master Lab';
  $('#fiche').innerHTML = `
<div class="wrap col items-start pt-32">
  <h1>Formation introuvable</h1>
  <p>Aucune formation ne correspond à ce lien. Elle a peut-être disparu de la session ${LAST} de Mon Master, ou l’adresse est incomplète.</p>
  <a class="btn p" href="formations.html">Voir toutes les formations</a>
</div>`;
}

function showFiche(m) {
  document.title = `${nom(m)} · Master Lab`;
  const yr = m.sessions[LAST] ? LAST : [...YEARS].reverse().find((a) => m.sessions[a]);
  const s = m.sessions[yr];
  const years = YEARS.filter((a) => m.sessions[a]?.candidatsPP != null);

  // Origine des personnes ayant accepté : une valeur absente reste « n.d. », un vrai 0 reste 0.
  const admitted = s.admisOrigines || {};
  const origins = originGroups(admitted, admitted.but);
  const oTot = origins.reduce((a, o) => a + (o.value ?? 0), 0);

  // Insertion : dernière promotion significative par indicateur, à 18 et 30 mois
  const ind = [
    ['Taux d’insertion', 'insertion', pc],
    ['Taux d’emploi', 'emploi', pc],
    ['Emplois stables', 'stables', pc],
    ['Emplois cadres ou professions intermédiaires', 'cadres', pc],
    ['Emplois à temps plein', 'tempsPlein', pc],
    ['Salaire net médian (temps plein)', 'salaireNet', eur],
  ];
  const cell = (mois, key, f) => {
    const p = insPoint(m, mois, key);
    return p ? `${f(p[key])} <span class="muted">(promo ${p.annee})</span>` : ND;
  };
  const hasIns = m.insDisc && ind.some(([, k]) => insPoint(m, 18, k) || insPoint(m, 30, k));
  const sections = [
    ['presentation', 'Présentation'],
    ['admission', 'Admission'],
    ['insertion', 'Insertion pro'],
  ];

  $('#fiche').innerHTML = `
  <div class="band"><div class="wrap col py-28">
    <button class="back" id="back">Retour</button>
    <div class="row between stack-m">
      <div class="col grow gap-8">
        <p class="eyebrow">${esc(m.etab)}${m.ville ? ` · ${esc(m.ville)}` : ''}</p>
        <h1>${esc(nom(m))}</h1>
        <div class="chips"><span class="chip">Mention ${esc(mentionLabel(m.mention))}</span><span class="chip">${esc(m.secteur || 'Secteur n.d.')}</span>${m.alternance ? '<span class="chip">Alternance</span>' : ''}<span class="chip">Session ${yr}</span></div>
      </div>
      <button class="btn p" data-cmp="${esc(m.ifc)}"></button>
    </div>
  </div></div>

  <nav class="tabs" aria-label="Sections de la fiche"><div class="in">${sections.map(([id, l]) => `<a href="#${id}">${l}</a>`).join('')}</div></nav>

  <div class="wrap col gap-24">
    ${yr !== LAST ? `<p class="note">Cette formation n’apparaît pas dans la session ${LAST} : les chiffres affichés sont ceux de ${yr}.</p>` : ''}
    <div class="grid cols-4 cols-m-2">
      <div class="kpi"><b>${fmt(s.places)}</b><span>Places ${help(DEF.places)}</span></div>
      <div class="kpi"><b>${fmt(s.candidatsPP)}</b><span>Candidats ${help(DEF.candidats)}</span></div>
      <div class="kpi"><b>${pc(s.tauxProposition)}</b><span>Taux d’accès ${help(DEF.taux)}</span></div>
      <div class="kpi"><b>${pc(insVal(m, 18, 'insertion'))}</b><span>Insertion à 18 mois (discipline) ${help(DEF.insertion)}</span></div>
    </div>

    <div class="fiche-grid">
      <div class="col gap-24 min-w-0">
        <section class="card col" id="presentation">
          <h2 class="m-0">Présentation</h2>
          <div class="info"><span>Parcours</span><b>${esc(m.parcours || ND)}</b></div>
          <div class="info"><span>Mention</span><b>${esc(mentionLabel(m.mention))}</b></div>
          <div class="info"><span>Établissement</span><b>${esc(m.etab)}</b></div>
          <div class="info"><span>Lieu d’enseignement</span><b>${esc(m.lieux || m.ville || ND)}</b></div>
          <div class="info"><span>Modalités</span><b>${esc(
            String(m.modalite || ND)
              .toLowerCase()
              .replace(/,/g, ', '),
          )}</b></div>
          <p class="muted">Le programme détaillé, les métiers visés, les frais et le coût de la vie ne figurent pas dans les données ouvertes : consulte le site de l’établissement et Mon Master.</p>
        </section>

        <section class="card col" id="admission">
          <h2 class="m-0">Admission</h2>
          <div class="grid cols-2 gap-28">
            <div class="col gap-8">
              <h3>Du dossier à l’inscription</h3>
              <p class="muted">Session ${yr}, phase principale</p>
              <div class="funnel">
                ${[
                  ['Candidats', s.candidatsPP],
                  ['Propositions', s.propositionsPP],
                  ['Acceptations', s.acceptesPP],
                  ['Places', s.places],
                ]
                  .map(
                    ([l, v]) =>
                      `<div class="hbar"><span>${l}</span><i style="--w:${v == null || !s.candidatsPP ? 0 : Math.min(100, Math.max(2, (v / s.candidatsPP) * 100))}%"></i><b>${fmt(v)}</b></div>`,
                  )
                  .join('')}
              </div>
            </div>
            <div class="col gap-8 items-center">
              <h3>Taux d’accès ${help(DEF.taux)}</h3>
              ${s.tauxProposition == null ? `<p>${ND}</p>` : `<div class="chart chart-donut" id="chart-taux" role="img" aria-label="Taux d’accès ${pc(s.tauxProposition)}"></div>`}
              <p class="muted text-center">${fmt(s.propositionsPP)} propositions pour ${fmt(s.candidatsPP)} candidats</p>
            </div>
            <div class="col gap-8">
              <h3>Candidats selon la session</h3>
              ${
                years.length
                  ? `<div class="chart chart-bars" id="chart-candidats" role="img" aria-label="${years.map((a) => `${a} : ${fmt(m.sessions[a].candidatsPP)} candidats`).join(', ')}"></div>
              <div class="legend-inline">${origins.map((o) => `<span><i style="background:${o.color}"></i>${o.name}</span>`).join('')}</div>`
                  : `<p>${ND}</p>`
              }
              <p class="muted">Candidats de la phase principale, par origine. 2023 : une seule phase d’admission et BUT non distingué (inclus dans les autres catégories) ; 2024 et 2025 : phase principale et complémentaire. À lire avec prudence.</p>
            </div>
            <div class="col gap-8">
              <h3>Origine des personnes ayant accepté ${help(DEF.origine)}</h3>
              ${
                oTot
                  ? `<div class="row gap-8">
                <button type="button" class="btn ghost" data-view="seats" aria-pressed="true">Par personne</button>
                <button type="button" class="btn ghost" data-view="pie" aria-pressed="false">En parts</button>
              </div>
              <div class="chart chart-hemicycle" id="chart-origines" role="img" aria-label="${origins.map((o) => `${o.name} ${fmt(o.value)}`).join(', ')}"></div>
              <div class="legend-list">${origins.map((o) => `<div><i style="background:${o.color}"></i>${o.name}<b>${fmt(o.value)}${o.value ? ` <span class="muted">· ${Math.round((o.value / oTot) * 100)} %</span>` : ''}</b></div>`).join('')}</div>
              <p class="muted">Un point = une personne. Effectifs, session ${yr}, toutes phases${yr === 2023 ? ' (BUT non distingué en 2023)' : ''}. « n.d. » : valeur non communiquée.</p>`
                  : `<p>${ND}</p>`
              }
            </div>
          </div>
        </section>

        <section class="card col" id="insertion">
          <h2 class="m-0">Insertion professionnelle</h2>
          <p class="note">Ces chiffres concernent la discipline « ${esc(INS_DISC[m.insDisc] || 'n.d.')} » de l’établissement, tous Masters confondus, pour les diplômés jusqu’en 2020. Ce n’est pas l’insertion de cette formation seule.</p>
          ${
            hasIns
              ? `<div class="overflow-x-auto"><table class="simple"><thead><tr><th scope="col">Indicateur</th><th scope="col">18 mois après</th><th scope="col">30 mois après</th></tr></thead><tbody>
            ${ind.map(([l, k, f]) => `<tr><th scope="row">${l}</th><td>${cell(18, k, f)}</td><td>${cell(30, k, f)}</td></tr>`).join('')}</tbody></table></div>
            <p class="muted">Dernière promotion disposant d’une valeur significative. « n.d. » : valeur non communiquée (échantillon trop petit).</p>`
              : '<p>Aucune donnée d’insertion exploitable pour cette discipline dans cet établissement (valeurs absentes ou non significatives).</p>'
          }
        </section>
      </div>

      <aside class="col gap-20">
        <div class="card col">
          <h3>En bref</h3>
          <div>
            <div class="info"><span>Lieu</span><b>${esc(m.ville || ND)}</b></div>
            <div class="info"><span>Région</span><b>${esc(m.region || ND)}</b></div>
            <div class="info"><span>Capacité</span><b>${fmt(s.places)} places</b></div>
            <div class="info"><span>Alternance</span><b>${m.alternance ? 'Oui' : 'Non'}</b></div>
            <div class="info"><span>Rang du dernier appelé</span><b>${fmt(s.rangDernierPP)}</b></div>
          </div>
          <button class="btn p" data-cmp="${esc(m.ifc)}"></button>
        </div>
        <div class="card col">
          <h3>Sur cette page</h3>
          <nav class="toc" aria-label="Sur cette page">${sections.map(([id, l]) => `<a href="#${id}">${l}</a>`).join('')}</nav>
        </div>
        <p class="muted p-0-4">Source : MESRI-SIES, Mon Master 2023-2025 et insertion professionnelle des diplômés de master 2010-2020, Licence Ouverte. Lieux géocodés avec geo.api.gouv.fr. Données générées le ${esc(DATA.meta.genere)}.</p>
      </aside>
    </div>
  </div>`;

  $('#back').addEventListener('click', () =>
    document.referrer.startsWith(location.origin) && history.length > 1
      ? history.back()
      : (location.href = 'formations.html'),
  );

  // Rubrique en cours surlignée dans les onglets et le sommaire
  const links = $$('.tabs a, .toc a');
  const spy = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.hash === '#' + e.target.id));
      }),
    { rootMargin: '-140px 0px -60% 0px' },
  );
  $$('section[id]').forEach((el) => spy.observe(el));
  syncButtons();

  // Graphiques ECharts, dessinés une fois leurs conteneurs dans la page
  if (s.tauxProposition != null) drawAccessRate($('#chart-taux'), s);
  if (years.length) drawCandidatesBySession($('#chart-candidats'), m, years);
  if (oTot) drawAdmittedOrigins($('#chart-origines'), origins, $$('[data-view]'));
}
