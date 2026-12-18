// Carte Leaflet (fond OpenStreetMap, sans clé) avec regroupement dynamique des villes (leaflet.markercluster).
// Dépend de vendor/leaflet, de vendor/leaflet/leaflet.markercluster.js et de app.js (esc).
const FRANCE = [
  [41.2, -5.4],
  [51.2, 9.8],
]; // vue d'arrivée : France métropolitaine ; l'outre-mer et l'étranger se voient en dézoomant (bouton « Outre-mer et étranger »)
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'; // fond coloré standard (comme Parcoursup)

/** Pastille ronde : sa taille grandit avec le nombre de formations qu'elle regroupe. */
function bubble(n, kind) {
  const s = Math.round(Math.min(68, 28 + 5.2 * Math.sqrt(n)));
  return L.divIcon({
    className: 'ml-bubble',
    iconSize: [s, s],
    html: `<div class="ml-b ${kind}" style="width:${s}px;height:${s}px;font-size:${s > 52 ? 18 : 14}px"><span>${n}</span></div>`,
  });
}
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
/** Formation située hors de la vue d'arrivée (outre-mer, étranger). */
const isFar = (m) => {
  const p = posOf(m);
  return !!p && !L.latLngBounds(FRANCE).contains(p);
};
const DOT = 30;
/** Point d'une formation : numéroté (30 px) quand elle est dans la liste du panneau, sinon simple point (20 px). (dx, dy) l'écarte de son site, en pixels. */
const dotIcon = (label, kind, dx = 0, dy = 0) => {
  const d = label === '' ? 20 : DOT;
  return L.divIcon({
    className: 'ml-bubble',
    iconSize: [d, d],
    iconAnchor: [d / 2 - dx, d / 2 - dy],
    html: `<div class="ml-b ${kind}" style="width:${d}px;height:${d}px;font-size:13px"><span>${label}</span></div>`,
  });
};

/**
 * createMap(el, onClick, onView) → { update({ villes, city, sel, numbers }), zoomBy(facteur), home() }
 * onClick reçoit { id } (un point) ou { ids } (une bulle) ; onView reçoit les identifiants des formations visibles à l'écran.
 * update reçoit les villes { ville, lat, lon, ms[] } déjà filtrées et numbers : Map identifiant → numéro dans la liste du panneau.
 * Chaque formation est un point, placé sur son site (campus, UFR) ou au centre de sa commune. De loin, les points
 * proches sont regroupés en une bulle qui additionne les formations ; en zoomant, elles se séparent.
 * Les formations d'un même site sont écartées en éventail (écart visuel, pas une position réelle).
 * Zoom : ⌘/Ctrl + molette, pincement du trackpad, double-clic ou boutons ; la molette seule fait défiler la page.
 * Sur écran tactile, un doigt fait défiler la page et deux doigts déplacent / zooment la carte.
 */
function createMap(el, onClick, onView) {
  if (!window.L || !L.markerClusterGroup) {
    el.innerHTML =
      '<p class="map-error">La carte n’a pas pu se charger. Vérifie ta connexion, puis recharge la page. La liste des formations reste disponible.</p>';
    return { update() {}, zoomBy() {}, home() {}, world() {}, isWorld: () => false };
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // moins de mouvement : Leaflet n'anime plus zoom, fondus ni envol
  const map = L.map(el, {
    zoomAnimation: !calm,
    markerZoomAnimation: !calm,
    fadeAnimation: !calm,
    zoomControl: false,
    scrollWheelZoom: false,
    zoomSnap: 1,
    zoomDelta: 1,
    minZoom: 2,
    maxZoom: 17,
    maxBounds: [
      [-85, -180],
      [85, 180],
    ],
    maxBoundsViscosity: 0.85,
    dragging: !L.Browser.mobile,
    tap: false,
    attributionControl: true,
  });
  map.attributionControl.setPrefix(false);
  // Vue d'ensemble : zoom fractionnaire pour remplir la carte. Ensuite les zooms se font par niveaux entiers (leaflet.markercluster regroupe par niveau entier).
  const fb = L.latLngBounds(FRANCE);
  map.options.zoomSnap = 0;
  const homeZoom = map.getBoundsZoom(fb, false, L.point(16, 16));
  map.setView(fb.getCenter(), homeZoom, { animate: false });
  map.options.zoomSnap = 1;

  const tiles = L.tileLayer(TILES, {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">contributeurs OpenStreetMap</a>',
  });
  // En file://, aucun Referer n'est envoyé et OpenStreetMap répond 403 : on garde seulement le contour et les bulles.
  if (location.protocol !== 'file:') tiles.addTo(map);
  // Les pays voisins (et la mer) sont voilés en gris ; la France garde les couleurs du fond, avec un léger voile bleu et un liseré.
  let veil;
  if (window.FRANCE_OUTLINE) {
    map.createPane('mask').style.zIndex = 250;
    const none = { interactive: false, pane: 'mask', smoothFactor: 1.5 };
    veil = L.polygon(
      [
        [
          [30, -30],
          [30, 30],
          [62, 30],
          [62, -30],
        ],
        ...FRANCE_OUTLINE,
      ],
      { ...none, stroke: false, fillColor: '#ddd3da', fillOpacity: 0.82 },
    ).addTo(map);
    L.polygon(FRANCE_OUTLINE, {
      ...none,
      color: '#4A2545',
      weight: 1.4,
      opacity: 0.55,
      fillColor: '#4A2545',
      fillOpacity: 0.07,
    }).addTo(map);
  }
  const notice = document.createElement('div');
  notice.className = 'map-hint';
  notice.setAttribute('role', 'status');
  el.appendChild(notice);
  let hintTimer;
  const hint = (txt, ms = 1600) => {
    notice.textContent = txt;
    notice.classList.add('on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => notice.classList.remove('on'), ms);
  };
  let tileErr = 0;
  tiles.on('tileerror', () => {
    if (++tileErr === 3) hint('Fond de carte indisponible (hors connexion ?). Les bulles restent utilisables.', 5000);
  });

  const group = L.markerClusterGroup({
    maxClusterRadius: 50,
    disableClusteringAtZoom: 14,
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: false,
    zoomToBoundsOnClick: true,
    animate: !calm,
    animateAddingMarkers: false,
    removeOutsideVisibleBounds: false,
    iconCreateFunction: (c) =>
      bubble(
        c.getAllChildMarkers().reduce((a, m) => a + m.options.n, 0),
        'cluster',
      ),
  }).addTo(map);
  group.on('clusterclick', (e) => onClick({ ids: e.layer.getAllChildMarkers().map((m) => m.options.ifc) })); // Leaflet zoome en plus sur la bulle
  group.on('clustermouseover', (e) => {
    const ms = e.layer.getAllChildMarkers(),
      n = ms.reduce((a, m) => a + m.options.n, 0),
      villes = new Set(ms.map((m) => m.options.ville));
    e.layer
      .bindTooltip(`<b>${plural(n, 'formation')}</b><br>dans ${plural(villes.size, 'ville')} · clique pour zoomer`, {
        direction: 'top',
        offset: [0, -14],
        className: 'ml-tip',
      })
      .openTooltip();
  });

  let st = { villes: [], city: undefined, sel: undefined, numbers: undefined },
    sig = '',
    dots = new Map();
  const solo = L.layerGroup().addTo(map); // formations de la liste du panneau (60 au plus) : toujours visibles et numérotées, hors des bulles
  const SOLO_MAX = 60;
  const lab = (m) => st.numbers?.get(m.options.ifc) ?? ''; // le numéro est celui de la liste du panneau
  function rebuild(villes) {
    group.clearLayers();
    solo.clearLayers();
    dots = new Map();
    const size = new Map(),
      seen = new Map(); // formations par site : les premières au centre, les suivantes en spirale autour
    villes.forEach((v) => v.ms.forEach((m) => size.set(posOf(m).join(), (size.get(posOf(m).join()) ?? 0) + 1)));
    const marks = villes.flatMap((v) =>
      v.ms.map((m, i) => {
        const p = posOf(m),
          k = p.join(),
          j = seen.get(k) ?? 0;
        seen.set(k, j + 1);
        const r = size.get(k) > 1 ? 22 * Math.sqrt(j) : 0,
          a = j * 2.4;
        const off = [r * Math.cos(a), r * Math.sin(a)];
        const mk = L.marker(p, {
          icon: dotIcon('', 'city', ...off),
          n: 1,
          ville: v.ville,
          ifc: m.ifc,
          off,
          label: `${nom(m)} · ${m.etab}`, // nom lu par les lecteurs d'écran (aria-label) ; pas de title : il doublerait l'info-bulle
          riseOnHover: true,
        });
        mk.bindTooltip(
          `<b>${esc(nom(m))}</b><br>${esc(m.etab)} · ${esc(m.ville || v.ville)}<br><span class="muted">${window.SITES?.[m.ifc] ? 'Lieu de formation' : 'Position : centre de la commune'}${size.get(k) > 1 ? ' · points écartés pour rester lisibles' : ''}</span>`,
          { direction: 'top', offset: [0, -DOT / 2], className: 'ml-tip' },
        );
        mk.on('click', () => onClick({ id: m.ifc }));
        mk.on('add', () => nameDot(mk)); // le point est recréé quand une bulle s'ouvre
        mk._l = '';
        mk._k = 'city';
        mk._solo = false;
        dots.set(m.ifc, mk);
        return mk;
      }),
    );
    group.addLayers(marks);
  }
  /** Nom accessible du point (setIcon et l'ajout à la carte recréent l'élément). */
  const nameDot = (mk) => mk.getElement()?.setAttribute('aria-label', mk.options.label);
  /** Numéros (liste du panneau) et point sélectionné (marine) : on ne remplace que les icônes qui changent. */
  function relabel() {
    const pin = st.numbers && st.numbers.size <= SOLO_MAX;
    dots.forEach((m, id) => {
      const want = !!pin && st.numbers.has(id);
      if (m._solo !== want) {
        m._solo = want;
        if (want) {
          group.removeLayer(m);
          solo.addLayer(m);
        } else {
          solo.removeLayer(m);
          group.addLayer(m);
        }
      }
      const l = lab(m),
        k = id === st.sel ? 'city sel' : 'city';
      if (m._l === l && m._k === k) return;
      m._l = l;
      m._k = k;
      m.setIcon(dotIcon(l, k, ...m.options.off));
      nameDot(m);
      m.setZIndexOffset(k === 'city sel' ? 1000 : 0);
    });
  }
  let viewTimer,
    viewSig = ''; // formations visibles à l'écran (même celles regroupées dans une bulle)
  function reportView() {
    clearTimeout(viewTimer);
    viewTimer = setTimeout(() => {
      const b = map.getBounds(),
        ids = [...dots.values()].filter((m) => b.contains(m.getLatLng())).map((m) => m.options.ifc),
        sg = ids.join();
      if (sg !== viewSig) {
        viewSig = sg;
        onView?.(ids);
      }
    }, 150);
  }
  map.on('moveend', reportView);
  const isWorld = () => map.getZoom() < homeZoom - 0.5;
  map.on('zoomend', () => veil?.setStyle({ fillOpacity: isWorld() ? 0 : 0.82 })); // le voile gris ne couvre que l'Europe : on l'enlève en vue du monde
  const world = () => {
    const b = L.latLngBounds(FRANCE);
    MASTERS.filter(isFar).forEach((m) => b.extend(posOf(m)));
    calm
      ? map.fitBounds(b, { padding: [30, 30], animate: false })
      : map.flyToBounds(b, { padding: [30, 30], duration: 1.1 });
  };
  const home = () =>
    calm
      ? map.setView(fb.getCenter(), homeZoom, { animate: false })
      : map.flyTo(fb.getCenter(), homeZoom, { duration: 0.9 });

  let target = null,
    anchor,
    wheelTimer;
  function flush() {
    if (map._animatingZoom || group._inZoomAnimation) {
      wheelTimer = setTimeout(flush, 80);
      return;
    } // attend la fin de l'animation en cours
    wheelTimer = null;
    const z = target;
    target = null;
    if (z == null) return;
    const d = z - map.getZoom(),
      step = Math.round(d) || (Math.abs(d) > 0.25 ? Math.sign(d) : 0); // niveaux entiers
    if (step) map.setZoomAround(anchor, map.getZoom() + step);
  }
  const zoomBy = (f) => (f > 1 ? map.zoomIn() : map.zoomOut());
  // ⌘/Ctrl + molette (le pincement du trackpad arrive comme Ctrl + molette) : zoom ; sinon la page défile.
  el.addEventListener(
    'wheel',
    (e) => {
      if (!(e.ctrlKey || e.metaKey)) {
        hint('⌘ / Ctrl + molette, ou pincement, pour zoomer');
        return;
      }
      e.preventDefault();
      // On cumule le geste puis on zoome une fois, en animé : zoomer à chaque cran sans animation désynchronise les regroupements.
      target = Math.min(
        map.getMaxZoom(),
        Math.max(map.getMinZoom(), (target ?? map.getZoom()) - e.deltaY * (e.ctrlKey ? 0.03 : 0.008)),
      );
      anchor = map.mouseEventToContainerPoint(e);
      if (!wheelTimer) wheelTimer = setTimeout(flush, 120); // au plus un zoom toutes les 120 ms pendant un geste continu
    },
    { passive: false },
  );
  if (L.Browser.mobile)
    el.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) hint('Deux doigts pour déplacer la carte');
      },
      { passive: true },
    );
  addEventListener('resize', () => map.invalidateSize());

  return {
    map,
    zoomBy,
    home,
    world,
    isWorld,
    update(next) {
      const prevCity = st.city;
      st = { ...st, ...next };
      const s = st.villes.map((v) => v.ms.map((m) => m.ifc).join()).join('|');
      if (s !== sig) {
        sig = s;
        rebuild(st.villes);
        reportView();
      }
      relabel();
      if (st.city && st.city !== prevCity) {
        // vue sur les formations de la ville
        const v = st.villes.find((x) => x.ville === st.city);
        const opts = { maxZoom: 16, padding: [60, 60] };
        if (v) {
          const b = L.latLngBounds(v.ms.map(posOf));
          calm ? map.fitBounds(b, { ...opts, animate: false }) : map.flyToBounds(b, { ...opts, duration: 0.9 });
        }
      } else if (!st.city && prevCity) home();
    },
  };
}
