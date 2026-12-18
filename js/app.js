// Master Lab : éléments communs (données, calculs, recherche, en-tête, pied de page, info-bulles, comparateur).
// Scripts classiques (pas de modules) : le site s'ouvre aussi directement depuis le disque.
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const params = new URLSearchParams(location.search);

/* ---------- Données (js/data.js, généré par scripts/build-data.mjs) ---------- */
// Sans js/data.js (page des mentions légales), les listes sont vides : seuls le menu et le pied de page servent.
const DATA = window.MASTERLAB ?? { masters: [], insertion: [], meta: { mentions: {}, groupes: {} } };
const MASTERS = DATA.masters;
const YEARS = [2023, 2024, 2025];
const LAST = 2025;
const ND = 'n.d.';
const byId = (id) => MASTERS.find((m) => m.ifc === id);
const MENTIONS = DATA.meta.mentions; // clé nationale (majuscules) -> libellé
const GROUPES = DATA.meta.groupes; // id -> libellé ; chaque formation a un champ groupe
const INS_DISC = { disc06: 'Lettres, langues, arts' };
const mentionLabel = (m) => MENTIONS[m] ?? m;

/* ---------- Mise en forme : une valeur absente s'affiche « n.d. », jamais 0 ---------- */
const nf = new Intl.NumberFormat('fr-FR');
const fmt = (n) => (n == null ? ND : nf.format(n));
const dec = (n, d = 1) => (n == null ? ND : n.toLocaleString('fr-FR', { maximumFractionDigits: d }));
const pc = (n, d = 0) => (n == null ? ND : `${dec(n, d)} %`);
const eur = (n) => (n == null ? ND : `${nf.format(Math.round(n))} €`);
const norm = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const titleCase = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/(^|[\s\-'’(])(\p{L})/gu, (m, p, c) => p + c.toUpperCase())
    .replace(/ (De|Du|Des|La|Le|Les|Et|En|Sur|Sous) /g, (m, w) => ` ${w.toLowerCase()} `)
    .replace(/([\s-])([DL])(['’])/g, (m, p, c, a) => p + c.toLowerCase() + a);
MASTERS.forEach((m) => {
  if (m.ville) m.ville = titleCase(m.ville);
}); // la source donne les villes en capitales

/* ---------- Indicateurs ---------- */
/** Session affichée : la plus récente où la formation existe. */
const sessionOf = (m, y = LAST) => m.sessions[y] ?? m.sessions[[...YEARS].reverse().find((a) => m.sessions[a])];
const taux = (m, y) => sessionOf(m, y).tauxProposition; // « taux d'accès » : voir DEF.taux
const nom = (m) =>
  !m.parcours || norm(m.parcours) === norm(mentionLabel(m.mention))
    ? mentionLabel(m.mention)
    : `${mentionLabel(m.mention)} – ${m.parcours}`;
const DEF = {
  taux: "Part des candidats de la phase principale qui ont reçu une proposition d'admission en phase principale. Calcul Master Lab (propositions ÷ candidats) : ce n'est pas un taux officiel ni votre probabilité d'être admis. Pour l'alternance, les propositions dépendent surtout des contrats d'apprentissage : le taux est naturellement bas.",
  candidats:
    'Candidats ayant confirmé une candidature à cette formation en phase principale. Une même personne candidate à plusieurs formations : on ne peut pas additionner les candidats de formations différentes.',
  places: "Capacité d'accueil déclarée par la formation sur Mon Master.",
  insertion:
    "Discipline de l'établissement, tous Masters confondus (pas cette formation seule), pour les diplômés jusqu'en 2020. Les valeurs « ns » (échantillon trop petit) ne sont pas affichées.",
  origine:
    "Source : Mon Master 2024-2025 (MESRI-SIES). Pour chaque formation, nombre de candidats ayant accepté une proposition, selon ce qu'ils faisaient l'année précédente : licence 3, licence professionnelle, BUT, master, autre formation ou aucune formation supérieure en France. Pour 2023, le fichier ne distingue pas le BUT.",
};
/** Info-bulle « ? » : le contenu est lu au clic par le gestionnaire plus bas. */
const help = (txt, label = 'Définition') =>
  `<span class="help"><button type="button" class="help-btn" data-help="${esc(txt)}" aria-label="${esc(label)}" aria-expanded="false">?</button></span>`;

/** Insertion : dernière promotion avec une valeur significative pour (établissement, discipline, délai). */
const INS = new Map();
DATA.insertion.forEach((r) => {
  const k = `${r.uai}|${r.disc}|${r.mois}`;
  (INS.get(k) ?? INS.set(k, []).get(k)).push(r);
});
const insRows = (m, mois) => INS.get(`${m.uai}|${m.insDisc}|${mois}`) ?? [];
function insPoint(m, mois, key) {
  let best = null;
  for (const r of insRows(m, mois)) if (r[key] != null && (!best || r.annee > best.annee)) best = r;
  return best;
}
const insVal = (m, mois, key) => insPoint(m, mois, key)?.[key] ?? null;

/* ---------- Recherche tolérante : accents, pluriels, tirets, « st » = « saint », une faute de frappe ---------- */
const canon = (s) =>
  norm(s)
    .replace(/['’\-_/(),.]/g, ' ')
    .replace(/\bste\b/g, 'sainte')
    .replace(/\bst\b/g, 'saint')
    .replace(/\s+/g, ' ')
    .trim();
const stem = (w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w);
function within1(a, b) {
  // distance d'édition <= 1
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = 0,
    diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else {
      i++;
      j++;
    }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}
const hayCache = new Map();
const hay = (m) =>
  hayCache.get(m) ??
  (hayCache.set(
    m,
    canon(
      [m.mention, mentionLabel(m.mention), GROUPES[m.groupe], m.parcours, m.etab, m.ville, m.region, m.secteur].join(
        ' ',
      ),
    ),
  ),
  hayCache.get(m));
// Mots vides ignorés dans une requête : « le » de « Le Mans » se retrouverait dans presque tous les libellés
const STOP = new Set(['l', 'd', 'a', 'au', 'aux', 'le', 'la', 'les', 'de', 'du', 'des', 'et', 'en', 'un', 'une']);
/** Tous les mots de la requête doivent se retrouver dans le texte, chacun au début d'un mot (« audiov » trouve
    « audiovisuel », « mans » ne trouve pas « romans ») : même mot au pluriel près, début de mot, ou une faute près. */
function matches(text, query) {
  const all = canon(query).split(' ').filter(Boolean);
  const words = all.some((w) => !STOP.has(w)) ? all.filter((w) => !STOP.has(w)) : all;
  if (!words.length) return true;
  const tokens = text.split(' ');
  return words.every((w) => {
    const s = stem(w);
    return tokens.some((t) => t.startsWith(w) || stem(t) === s || (s.length >= 5 && within1(stem(t), s)));
  });
}
/** Zone : ville, département, région, ou nom de l'établissement (« Grenoble » trouve l'Université Grenoble Alpes à
    Saint-Martin-d'Hères). L'académie n'est pas comparée : « Grenoble » ne doit pas renvoyer Chambéry. Session 2025. */
function filterMasters({ q = '', zone = '', groupe = '', mention = '', alt = false, tauxMin = 0 } = {}) {
  return MASTERS.filter((m) => {
    if (!m.sessions[LAST]) return false; // formation absente de la session 2025
    return (
      matches(hay(m), q) &&
      matches(canon(`${m.ville} ${m.region} ${window.DEPTS?.[m.dept] ?? ''} ${m.etab}`), zone) &&
      (!groupe || m.groupe === groupe) &&
      (!mention || m.mention === mention) &&
      (!alt || m.alternance) &&
      (tauxMin <= 0 || (taux(m) != null && Math.round(taux(m)) >= tauxMin)) // comparé au taux affiché (arrondi) : 9,8 % s'affiche « 10 % »
    );
  });
}

/** Listes déroulantes : groupes de mentions, puis mentions rangées par groupe. */
const groupeOptions = (first = 'Tous les groupes') =>
  `<option value="">${first}</option>` +
  Object.entries(GROUPES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
    .join('');
const mentionOptions = (first = 'Toutes') =>
  `<option value="">${first}</option>` +
  Object.entries(GROUPES)
    .map(
      ([g, gl]) =>
        `<optgroup label="${esc(gl)}">${Object.entries(MENTIONS)
          .filter(([k]) => MASTERS.some((m) => m.mention === k && m.groupe === g))
          .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
          .join('')}</optgroup>`,
    )
    .join('');

/* ---------- Mémoire du navigateur (seule la sélection du comparateur y est gardée) ---------- */
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('ml_' + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('ml_' + k, JSON.stringify(v));
    } catch {
      /* stockage indisponible */
    }
  },
};

/* ---------- Menu burger (l'en-tête et le pied de page sont écrits dans chaque page HTML) ---------- */
const dataDate = $('#data-date');
if (dataDate && DATA.meta.genere) dataDate.textContent = `, du ${DATA.meta.genere}`;
const hd = $('.hd'),
  burger = $('.burger', hd);
// Hauteur réelle de l'en-tête, pour la photo de l'accueil qui remplit le reste de l'écran
const setHeaderHeight = () => document.documentElement.style.setProperty('--hd-h', `${hd.offsetHeight}px`);
setHeaderHeight();
addEventListener('resize', setHeaderHeight);
const setMenu = (open) => {
  hd.classList.toggle('open', open);
  burger.setAttribute('aria-expanded', open);
};
burger.addEventListener('click', () => setMenu(!hd.classList.contains('open')));
document.addEventListener('click', (e) => {
  if (!hd.contains(e.target)) setMenu(false);
}); // le volet recouvre la page : un clic ailleurs le ferme
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setMenu(false);
});

/* ---------- Info-bulles « ? » : clic ou survol pour ouvrir ; clic ailleurs, Échap ou défilement pour fermer ---------- */
let pop = null,
  popBtn = null,
  pinned = false;
function closePop() {
  pop?.remove();
  popBtn?.setAttribute('aria-expanded', 'false');
  pop = popBtn = null;
  pinned = false;
}
function openPop(btn) {
  if (popBtn === btn) return;
  closePop();
  pop = document.createElement('div');
  pop.className = 'help-pop';
  pop.setAttribute('role', 'tooltip');
  pop.textContent = btn.dataset.help;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect(),
    w = pop.offsetWidth,
    h = pop.offsetHeight;
  const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), innerWidth - w - 12);
  const top = r.bottom + 10 + h > innerHeight - 8 ? Math.max(8, r.top - h - 10) : r.bottom + 10;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  btn.setAttribute('aria-expanded', 'true');
  popBtn = btn;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.help-btn');
  if (b) {
    if (popBtn === b && pinned) closePop();
    else {
      openPop(b);
      pinned = true;
    }
    e.stopPropagation();
    return;
  }
  if (pop && !e.target.closest('.help-pop')) closePop();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closePop();
});
addEventListener('scroll', closePop, { passive: true });
addEventListener('resize', closePop);
if (matchMedia('(hover: hover)').matches) {
  document.addEventListener('mouseover', (e) => {
    const b = e.target.closest('.help-btn');
    if (b) openPop(b);
  });
  document.addEventListener('mouseout', (e) => {
    if (!pinned && e.target.closest('.help-btn')) closePop();
  });
}

/* Messages courts */
/** actions : [{ label, href }] (lien) ou [{ label, run }] (bouton). La première action est l'action principale ;
    le message reste plus longtemps pour laisser le temps de cliquer. */
function toast(msg, actions = []) {
  $('.toast')?.remove();
  const actionHtml = (a, i) => {
    const primary = a.primary ?? (i === 0 && !actions.some((x) => 'primary' in x));
    const cls = primary ? 'toast-act p' : 'toast-act';
    return a.href
      ? `<a class="${cls}" href="${esc(a.href)}">${esc(a.label)}</a>`
      : `<button type="button" class="${cls}" data-act="${i}">${esc(a.label)}</button>`;
  };
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="toast" role="status"><span class="toast-msg">${esc(msg)}</span>${actions.length ? `<span class="toast-actions">${actions.map(actionHtml).join('')}</span>` : ''}</div>`,
  );
  const t = $('.toast'); // on garde l'élément : un second toast ne doit pas être retiré par le minuteur du premier
  const close = () => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 160);
  };
  t.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) {
      actions[+b.dataset.act].run();
      close();
    }
  });
  setTimeout(close, actions.length ? 7000 : 2600);
}

/** Chiffre qui monte de 0 à sa valeur (sauf si l'utilisateur préfère moins de mouvement). */
function countUp(el, to, format = fmt) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !isFinite(to)) {
    el.textContent = format(to);
    return;
  }
  const t0 = performance.now(),
    dur = 600;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    el.textContent = format(Math.round(to * (1 - Math.pow(1 - k, 3))));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- Comparateur (3 formations au plus, mémorisé dans ce navigateur) ---------- */
const cmps = () => store.get('cmp', []).filter(byId); // un identifiant inconnu (ancienne version des données) ne doit pas occuper une des 3 places
function syncButtons() {
  $$('[data-cmp]').forEach((b) => {
    const on = cmps().includes(b.dataset.cmp);
    b.setAttribute('aria-pressed', on);
    b.textContent = on ? '✓ Comparé' : 'Comparer';
  });
}
/** Après un ajout : aller au comparateur, ou annuler (retour à la liste d'avant). */
const cmpActions = (prev) => [
  { label: 'Voir le comparateur →', href: 'comparateur.html' },
  {
    label: 'Annuler',
    run: () => {
      store.set('cmp', prev);
      toast('Annulé');
      syncButtons();
      document.dispatchEvent(new Event('ml:change'));
    },
  },
];
/** Comparateur plein : on propose de remplacer l'une des 3 formations plutôt que de refuser. */
function askSwap(id) {
  $('#swap')?.remove();
  document.body.insertAdjacentHTML(
    'beforeend',
    `<dialog id="swap" class="swap" aria-labelledby="swap-t">
    <h2 class="h3" id="swap-t">Comparateur plein</h2>
    <p class="muted">Remplacer quelle formation par « ${esc(nom(byId(id)))} » ?</p>
    <div class="col gap-8">${cmps()
      .map((x) => `<button type="button" class="btn" data-swap="${esc(x)}">${esc(nom(byId(x)))}</button>`)
      .join('')}</div>
    <div class="row between"><a href="comparateur.html">Voir le comparateur</a><button type="button" class="btn ghost" data-close>Annuler</button></div>
  </dialog>`,
  );
  const d = $('#swap');
  d.addEventListener('click', (e) => {
    const t = e.target.closest('[data-swap]');
    if (t) {
      const prev = cmps();
      store.set(
        'cmp',
        prev.map((x) => (x === t.dataset.swap ? id : x)),
      );
      toast('Formation remplacée', cmpActions(prev));
      syncButtons();
      document.dispatchEvent(new Event('ml:change'));
    }
    if (t || e.target === d || e.target.closest('[data-close]')) d.close();
  });
  d.addEventListener('close', () => d.remove());
  d.showModal();
}
document.addEventListener('click', (e) => {
  const cmp = e.target.closest('[data-cmp]');
  if (!cmp) return;
  const id = cmp.dataset.cmp,
    list = cmps();
  if (list.includes(id)) {
    store.set(
      'cmp',
      list.filter((x) => x !== id),
    );
    toast('Retiré du comparateur');
  } else if (list.length >= 3) {
    askSwap(id);
    return;
  } else {
    store.set('cmp', [...list, id]);
    toast(`Ajouté au comparateur (${list.length + 1}/3)`, cmpActions(list));
  }
  syncButtons();
  document.dispatchEvent(new Event('ml:change'));
});

/* ---------- Carte de formation (liste, quiz) ---------- */
const chips = (m, tag = 'div') =>
  `<${tag} class="chips"><span class="chip">${fmt(sessionOf(m).places)} places</span><span class="chip">Taux d’accès ${pc(taux(m))}</span>${m.alternance ? '<span class="chip">Alternance</span>' : ''}</${tag}>`;
/** level : niveau du titre (3 sous un h2, 2 directement sous le h1 de la page). */
const card = (m, extra = '', level = 3) => `
<article class="fc">
  <div class="grow col gap-8">
    <p class="eyebrow">${esc(m.etab)}${m.ville ? ` · ${esc(m.ville)}` : ''}</p>
    <h${level} class="h3"><a href="fiche.html?id=${esc(m.ifc)}">${esc(nom(m))}</a></h${level}>
    ${chips(m)}${extra}
  </div>
  <div class="acts">
    <a class="btn p" href="fiche.html?id=${esc(m.ifc)}">Voir la formation</a>
    <button class="btn" data-cmp="${esc(m.ifc)}"></button>
  </div>
</article>`;

/* ---------- Villes : regroupement des formations pour la carte ---------- */
/** Position d'une formation : son site (js/sites.js) ou le centre de sa commune ; null si inconnue. */
const posOf = (m) => window.SITES?.[m.ifc] ?? (m.lat != null && m.lon != null ? [m.lat, m.lon] : null);
/** Commune d'une formation sans ville dans les données : dernier morceau du premier lieu de formation (« … - VERONA (37) »). */
const lieuVille = (m) => {
  const c = String(m.lieux ?? '')
    .split(/(?<=\))\s*[,|]\s*/)[0]
    .replace(/\s*\(\d{2,3}[AB]?\)\s*$/, '')
    .split(/\s+[-–]\s+/)
    .pop()
    .trim()
    .toLowerCase();
  return c ? c.replace(/(^|[\s'’-])\p{L}/gu, (x) => x.toUpperCase()) : null;
};
/** Nom de la ville sous laquelle byCity range chaque formation (précisé par la région si deux villes portent le même nom : Saint-Denis, Réunion et Île-de-France). */
const cityName = new Map();
/** Seules les formations sans aucune position restent hors carte. L'outre-mer et l'étranger sont placés, hors de la vue sur la France. */
function byCity(list) {
  const cities = new Map(),
    hors = [];
  for (const m of list) {
    const p = posOf(m),
      ville = m.ville || lieuVille(m);
    if (!p || !ville) {
      hors.push(m);
      continue;
    }
    const k = `${ville}|${m.dept ?? m.region ?? ''}`;
    (cities.get(k) ?? cities.set(k, { ville, region: m.region, ms: [] }).get(k)).ms.push(m);
  }
  const names = new Map();
  cities.forEach((c) => names.set(c.ville, (names.get(c.ville) ?? 0) + 1));
  const villes = [...cities.values()].map((c) => {
    const ville = names.get(c.ville) > 1 && c.region ? `${c.ville} (${c.region})` : c.ville;
    c.ms.forEach((m) => cityName.set(m, ville));
    return {
      ...c,
      ville,
      lat: c.ms.reduce((a, m) => a + posOf(m)[0], 0) / c.ms.length,
      lon: c.ms.reduce((a, m) => a + posOf(m)[1], 0) / c.ms.length,
    };
  });
  return { villes, hors };
}

syncButtons();

/* ---------- Autocomplétion des champs « Mots-clés » et « Zone géographique » ; tolère les fautes d'orthographe ---------- */
(() => {
  const fields = [
    ['zone', $$('input#zone')],
    ['q', $$('input#q')],
  ].filter(([, inputs]) => inputs.length);
  if (!fields.length) return;
  const lev = (a, b) => {
    // distance d'édition
    const d = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = d[0];
      d[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const t = d[j];
        d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = t;
      }
    }
    return d[b.length];
  };
  // Propositions de chaque champ, comptées en formations de la session 2025
  const entriesFor = (field) => {
    const count = new Map();
    const add = (kind, label) => {
      if (!label) return;
      const key = kind + label;
      (count.get(key) ?? count.set(key, { kind, label, n: 0, c: canon(label) }).get(key)).n++;
    };
    MASTERS.filter((m) => m.sessions[LAST]).forEach((m) => {
      if (field === 'zone') {
        add('Ville', m.ville);
        add('Département', window.DEPTS?.[m.dept]);
        add('Région', m.region);
      } else {
        add('Mention', mentionLabel(m.mention));
        add('Groupe', GROUPES[m.groupe]);
        // Parcours tel qu'affiché sur la fiche (capitales de la source adoucies), sans doublon de la mention
        const parcours = m.parcours === m.parcours?.toUpperCase() ? titleCase(m.parcours) : m.parcours;
        if (parcours && norm(parcours) !== norm(mentionLabel(m.mention))) add('Parcours', parcours);
        add('Établissement', m.etab);
      }
    });
    return [...count.values()];
  };
  const entries = Object.fromEntries(fields.map(([field]) => [field, entriesFor(field)]));
  const rank = (o, q) => {
    if (o.c.startsWith(q)) return 0;
    const ws = o.c.split(' ');
    if (ws.some((w) => w.startsWith(q))) return 1;
    if (o.c.includes(q)) return 2;
    const tol = q.length >= 6 ? 2 : q.length >= 3 ? 1 : 0; // faute de frappe : le début du mot ressemble à ce qui est tapé
    if (!tol) return null;
    const near = (t) => Math.min(...[-1, 0, 1].map((k) => lev(q, t.slice(0, q.length + k)))); // début du mot, à une lettre de longueur près
    const d = Math.min(near(o.c), ...ws.map(near));
    return d <= tol ? 3 + d : null;
  };
  const suggest = (field, q) => {
    q = canon(q);
    if (q.length < 2) return [];
    return entries[field]
      .map((o) => [o, rank(o, q)])
      .filter(([, r]) => r != null)
      .sort((a, b) => a[1] - b[1] || b[0].n - a[0].n || a[0].label.localeCompare(b[0].label, 'fr'))
      .slice(0, 7)
      .map(([o]) => o);
  };

  fields.forEach(([field, inputs]) =>
    inputs.forEach((inp, idx) => {
      const box = document.createElement('ul'),
        id = `${field}-sugg-${idx}`;
      box.className = 'sugg';
      box.id = id;
      box.setAttribute('role', 'listbox');
      box.hidden = true;
      inp.parentElement.appendChild(box);
      inp.setAttribute('role', 'combobox');
      inp.setAttribute('aria-autocomplete', 'list');
      inp.setAttribute('aria-controls', id);
      inp.setAttribute('aria-expanded', 'false');
      inp.autocomplete = 'off';
      let items = [],
        cur = -1;
      const close = () => {
        box.hidden = true;
        cur = -1;
        inp.setAttribute('aria-expanded', 'false');
        inp.removeAttribute('aria-activedescendant');
      };
      const mark = () => {
        [...box.children].forEach((li, i) => li.setAttribute('aria-selected', i === cur));
        if (cur >= 0) inp.setAttribute('aria-activedescendant', `${id}-${cur}`);
        else inp.removeAttribute('aria-activedescendant');
      };
      const choose = (o) => {
        inp.value = o.label;
        close();
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      };
      const open = () => {
        items = suggest(field, inp.value);
        if (!items.length) return close();
        box.innerHTML = items
          .map(
            (o, i) =>
              `<li role="option" id="${id}-${i}" data-i="${i}"><b>${esc(o.label)}</b><span>${o.kind} · ${o.n} formation${o.n > 1 ? 's' : ''}</span></li>`,
          )
          .join('');
        box.hidden = false;
        cur = -1;
        inp.setAttribute('aria-expanded', 'true');
      };
      inp.addEventListener('input', (e) => {
        if (e.isTrusted) open();
      });
      inp.addEventListener('focus', open);
      inp.addEventListener('blur', () => setTimeout(close, 120));
      inp.addEventListener('keydown', (e) => {
        if (box.hidden) {
          if (e.key === 'ArrowDown') open();
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          mark();
        } else if (e.key === 'Enter' && cur >= 0) {
          e.preventDefault();
          choose(items[cur]);
        } else if (e.key === 'Escape') close();
      });
      box.addEventListener('mousedown', (e) => {
        const li = e.target.closest('li');
        if (li) {
          e.preventDefault();
          choose(items[+li.dataset.i]);
        }
      });
    }),
  );
})();
