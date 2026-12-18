$('#groupe').innerHTML = groupeOptions();
$('#mention').innerHTML = mentionOptions();
const filters = {
  q: params.get('q') || '',
  zone: params.get('zone') || '',
  groupe: params.get('groupe') || '',
  mention: params.get('mention') || '',
  alt: false,
  tauxMin: 0,
};
['q', 'zone', 'groupe', 'mention'].forEach((k) => ($('#' + k).value = filters[k]));
// État de la carte dans l'adresse (#Ville/id) : au retour d'une fiche, la carte revient au même zoom.
let [city, sel] = decodeURIComponent(location.hash.slice(1)).split('/');
let grp = [],
  view = []; // grp : formations de la bulle cliquée ; view : formations visibles à l'écran
const MAX_VIEW = 60; // au-delà, la liste de la zone affichée serait trop longue : on garde le résumé par ville
const map = createMap(
  $('#emap'),
  (e) => {
    if (e.ids) {
      grp = e.ids.map(byId);
      city = sel = undefined;
    } else if (e.id) {
      sel = e.id;
      city = cityName.get(byId(sel));
      grp = [];
    }
    render();
    if (innerWidth <= 700) $('#panel').scrollIntoView({ behavior: 'smooth' });
    else $('#map').scrollIntoView({ behavior: 'smooth', block: 'start' }); // comme après une recherche : la carte entière à l'écran
  },
  (ids) => {
    view = ids.map(byId);
    if (!city && !grp.length) render();
  },
);
const mini = (x, i) =>
  `<button class="mini" data-id="${esc(x.ifc)}"><span class="eyebrow">${i + 1} · ${esc(x.etab)}</span><br><b>${esc(nom(x))}</b><br>${chips(x, 'span')}</button>`;
const queryString = () =>
  new URLSearchParams(
    Object.entries({ q: filters.q, zone: filters.zone, groupe: filters.groupe, mention: filters.mention }).filter(
      ([, v]) => v,
    ),
  ).toString();

function render() {
  const list = filterMasters(filters),
    { villes, hors } = byCity(list);
  const c = villes.find((x) => x.ville === city);
  if (!c) city = sel = undefined;
  if (!c?.ms.some((m) => m.ifc === sel)) sel = undefined;
  grp = grp.filter((m) => list.includes(m)); // un filtre peut retirer des formations de la bulle
  const vis = view.filter((m) => list.includes(m));
  const set = c ? c.ms : grp.length ? grp : vis.length && vis.length <= MAX_VIEW ? vis : []; // formations numérotées : celles de la liste du panneau
  const qs = queryString();
  history.replaceState(
    null,
    '',
    location.pathname + (qs ? '?' + qs : '') + (city ? '#' + encodeURIComponent(city + (sel ? '/' + sel : '')) : ''),
  );
  map.update({ villes, city, sel, numbers: new Map(set.map((m, i) => [m.ifc, i + 1])) });
  $('[data-reset]').hidden = !c && !grp.length;
  $('#sub').textContent = `${list.length} formation${list.length > 1 ? 's' : ''} · session 2025`;
  const far = list.filter(isFar); // outre-mer et étranger : hors de la vue d'arrivée, accessibles par ce bouton
  $('[data-world]').dataset.n = far.length;
  syncWorld();

  const horsHtml = hors.length
    ? `<p class="muted">${hors.length} formation${hors.length > 1 ? 's' : ''} sans lieu localisé, absente${hors.length > 1 ? 's' : ''} de la carte : <a href="formations.html${qs ? '?' + qs : ''}">voir dans la liste</a>.</p>`
    : '';
  const m = sel && byId(sel);
  $('#panel').innerHTML = panelHtml({ m, c, vis, list, villes, horsHtml, qs });
  const key = (city || '') + '/' + (sel || '') + '/' + grp.length; // fondu du panneau seulement quand son contenu change (pas à chaque frappe)
  if (key !== panelKey) {
    panelKey = key;
    const p = $('#panel');
    p.classList.remove('fresh');
    void p.offsetWidth;
    p.classList.add('fresh');
  }
  syncButtons();
}
let panelKey;

/** Contenu du panneau, du plus précis au plus général : formation choisie, ville, bulle, zone affichée, résumé par ville. */
function panelHtml({ m, c, vis, list, villes, horsHtml, qs }) {
  const s = (n) => (n > 1 ? 's' : '');
  if (m) {
    return `
    <button class="back" data-back>Formations à ${esc(cityName.get(m) ?? m.ville)}</button>
    <p class="eyebrow">${esc(m.etab)} · ${esc(m.ville || cityName.get(m))}</p>
    <h2 class="m-0">${esc(nom(m))}</h2>
    <p class="muted m-0">${esc(GROUPES[m.groupe])} · discipline Lettres, sciences du langage, arts</p>
    ${chips(m)}
    <div class="grid cols-2 cols-m-2 gap-10">
      <div class="kpi"><b>${fmt(sessionOf(m).places)}</b><span>Places</span></div>
      <div class="kpi"><b>${pc(taux(m))}</b><span>Taux d’accès ${help(DEF.taux)}</span></div>
      <div class="kpi"><b>${fmt(sessionOf(m).candidatsPP)}</b><span>Candidats</span></div>
      <div class="kpi"><b>${pc(insVal(m, 18, 'insertion'))}</b><span>Insertion à 18 mois ${help(DEF.insertion)}</span></div>
    </div>
    <a class="btn p" href="fiche.html?id=${esc(m.ifc)}">Voir la formation</a>
    <button class="btn" data-cmp="${esc(m.ifc)}"></button>`;
  }
  if (c) {
    return `
    <p class="eyebrow">${c.ms.length} formation${s(c.ms.length)}</p>
    <h2 class="m-0">${esc(c.ville)}</h2>
    ${c.ms.map(mini).join('')}`;
  }
  if (grp.length) {
    return `
    <p class="eyebrow">Bulle sélectionnée</p>
    <h2 class="m-0">${grp.length} formation${s(grp.length)}</h2>
    ${grp.map(mini).join('')}`;
  }
  if (vis.length && vis.length <= MAX_VIEW) {
    return `
    <p class="eyebrow">Zone affichée</p>
    <h2 class="m-0">${vis.length} formation${s(vis.length)}</h2>
    <p class="muted m-0">La liste suit la carte : déplace-la ou zoome pour la changer.</p>
    ${vis.map(mini).join('')}`;
  }
  if (list.length) {
    const parVille = villes.slice().sort((a, b) => b.ms.length - a.ms.length);
    return `
    <h2 class="m-0">${list.length} formation${s(list.length)} trouvée${s(list.length)}</h2>
    <p>Clique sur une bulle pour lister ses formations, ou zoome : sous ${MAX_VIEW} formations dans la zone, elles sont listées ici.</p>
    ${parVille.map((x) => `<button class="mini" data-city="${esc(x.ville)}"><b>${esc(x.ville)}</b> <span class="muted">· ${x.ms.length} formation${s(x.ms.length)}</span></button>`).join('')}
    ${horsHtml}<a href="formations.html${qs ? '?' + qs : ''}">Voir ces résultats en liste →</a>`;
  }
  return '<h2 class="m-0">Aucune formation</h2><p>Aucun Master ne correspond à ces critères. Élargis ta recherche.</p><a class="btn" href="carte.html">Effacer la recherche</a>';
}

// Liste de villes et bouton de retour (la carte gère ses propres clics)
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-city],[data-id],[data-reset],[data-back]');
  if (!t || !t.closest('#map, #panel')) return;
  if (t.dataset.city) {
    city = t.dataset.city;
    sel = undefined;
    grp = [];
  } else if (t.dataset.id) {
    sel = t.dataset.id;
    city = cityName.get(byId(sel));
    grp = [];
  } else if (t.hasAttribute('data-reset')) {
    if (!city) map.home();
    city = sel = undefined;
    grp = [];
  } else sel = undefined;
  render();
});
// Les filtres s'appliquent au fil de la saisie (sans attendre le bouton)
let timer;
const hasFilter = () =>
  filters.q || filters.zone || filters.groupe || filters.mention || filters.alt || filters.tauxMin > 0;
/** Bouton « Outre-mer et étranger » (« Vue France » une fois dézoomé) ; caché s’il ferait doublon avec « Vue France » d’une ville ouverte. */
function syncWorld() {
  const w = $('[data-world]'),
    n = +w.dataset.n || 0;
  w.hidden = !n || (map.isWorld() && !$('[data-reset]').hidden);
  w.textContent = map.isWorld() ? 'Vue France' : `Outre-mer et étranger (${n})`;
}
/** Après une recherche validée : la page descend jusqu'à la carte, cadrée sur les résultats. */
function showResults() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('#map').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  if (city) return; // une ville ouverte garde son cadrage
  const list = filterMasters(filters);
  if (hasFilter() && list.length) map.fitTo(list.some((m) => !isFar(m)) ? list.filter((m) => !isFar(m)) : list);
  else map.home();
}
const apply = (validated = false) => {
  ['q', 'zone', 'groupe', 'mention'].forEach((k) => (filters[k] = $('#' + k).value));
  filters.alt = $('#alt').checked;
  filters.tauxMin = +$('#taux-min').value;
  render();
  if (validated) showResults();
}; // la ville ouverte reste affichée tant qu'elle correspond aux filtres (render() la referme sinon)
$('#search').addEventListener('input', (e) => {
  clearTimeout(timer);
  const typing = e.isTrusted && e.target.type === 'text'; // frappe au clavier : on attend, sans faire défiler
  timer = setTimeout(() => apply(!typing), typing ? 250 : 0); // suggestion choisie, liste, case : recherche validée
});
$('#search').addEventListener('submit', (e) => {
  e.preventDefault();
  clearTimeout(timer);
  apply(true);
});
$('[data-world]').addEventListener('click', () => (map.isWorld() ? map.home() : map.world()));
map.map?.on('zoomend', syncWorld);
$$('[data-zoom]').forEach((b) => b.addEventListener('click', () => map.zoomBy(+b.dataset.zoom)));
$('#tb-toggle').addEventListener('click', (e) => {
  const o = $('#search').classList.toggle('open');
  e.currentTarget.setAttribute('aria-expanded', o);
  e.currentTarget.textContent = o ? 'Moins de filtres' : 'Plus de filtres';
});
render();
if (city || hasFilter()) showResults(); // arrivée depuis l'accueil (recherche, ou point d'une formation) : la carte à l'écran
