// Position du lieu de formation (campus, UFR…) nommé sur Mon Master, via Nominatim (OpenStreetMap).
// Écrit js/sites.js : { ifc: [lat, lon] }. Une formation absente reste au centre de sa commune (js/data.js).
// Usage : node scripts/geocode-sites.mjs   (1 requête par seconde, règle d'usage de Nominatim)
import { readFileSync, writeFileSync } from 'node:fs';

globalThis.window = {};
new Function(readFileSync('js/data.js', 'utf8'))();
const masters = window.MASTERLAB.masters.filter((m) => m.lat != null && m.ville);

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\bst(e?)\b/g, 'saint$1').replace(/[^a-z0-9]+/g, ' ').trim();
const km = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 111 * Math.cos((a * Math.PI) / 180));
const PLACES = /^(university|college|school|library|research_institute|arts_centre|music_school|education|educational_institution|research|yes)$/;

/** Noms à essayer, du plus précis au moins précis, pour le lieu situé dans la commune de la formation. */
function names(m) {
  const entry = String(m.lieux ?? '').split(/(?<=\))\s*[,|]\s*/).find((e) => norm(e).includes(norm(m.ville)));
  if (!entry) return [];
  const parts = entry.replace(/\s*\(\d{2,3}[AB]?\)\s*$/, '').split(/\s+[-–]\s+/).slice(0, -1) // le dernier morceau est la ville
    .map((p) => p.replace(/\(.*?\)/g, '').replace(/[.\s]+$/, '').trim()).filter((p) => p.length > 4);
  const full = parts.join(' ');
  if (SKIP.has(full)) return [];
  // Un morceau qui désigne un site (« Berges du Rhône », « Rue Rachais ») : ne pas retomber sur l'UFR, située parfois ailleurs.
  const sites = parts.filter((p) => /^(campus|site|rue|berges|porte|maison|centre)\b/i.test(p));
  return [...new Set([full, ...(sites.length ? sites : parts.slice().reverse())])]
    .filter((n) => n && !/^faculté des lettres$/i.test(n)); // trop vague : plusieurs sites portent ce nom
}
// Recherche brute qui tombe sur une annexe (ici la Maison de la recherche, pas le campus Nation, introuvable) : commune.
const SKIP = new Set(['Université Sorbonne Nouvelle Paris 3']);

const cache = new Map();
async function search(q, fr = true) {
  if (!cache.has(q)) {
    await new Promise((r) => setTimeout(r, 1100));
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5${fr ? '&countrycodes=fr' : ''}&q=${encodeURIComponent(q)}`;
    const r = await fetch(url, { headers: { 'User-Agent': 'masterlab-geocode (projet etudiant)' } });
    if (!r.ok) throw new Error(`Nominatim ${r.status} : arrêt, rien n'est écrit`);
    cache.set(q, await r.json());
  }
  return cache.get(q);
}

const out = {};
// Formations sans commune dans les données (Corte, université partenaire à l'étranger) : on place le premier lieu nommé, pays non limité.
for (const m of window.MASTERLAB.masters.filter((x) => x.lat == null && x.lieux)) {
  const first = String(m.lieux).split(/(?<=\))\s*[,|]\s*/)[0].replace(/\s*\(\d{2,3}[AB]?\)\s*$/, '').replace(/\(.*?\)/g, '');
  const parts = first.split(/\s+[-–]\s+/).map((p) => p.trim()).filter(Boolean);
  const city = parts.at(-1), place = parts.slice(0, -1).join(' ');
  for (const q of [`${place}, ${city}`, place, city]) {
    const hit = (await search(q, false)).find((h) => PLACES.test(h.type) || h.addresstype === 'city' || h.addresstype === 'town' || h.addresstype === 'village');
    if (hit && norm(hit.display_name).includes(norm(city))) { out[m.ifc] = [+(+hit.lat).toFixed(5), +(+hit.lon).toFixed(5)]; break; }
  }
}
for (const m of masters) {
  for (const n of names(m)) {
    const hit = (await search(`${n}, ${m.ville}`)).find((h) => PLACES.test(h.type) && km(m.lat, m.lon, +h.lat, +h.lon) < 12);
    if (hit) { out[m.ifc] = [+(+hit.lat).toFixed(5), +(+hit.lon).toFixed(5)]; break; }
  }
}
writeFileSync('js/sites.js', `// Généré par scripts/geocode-sites.mjs (© contributeurs OpenStreetMap). Ne pas éditer à la main.\nwindow.SITES = ${JSON.stringify(out)};\n`);
console.log(`${Object.keys(out).length} formations placées, ${masters.filter((m) => !out[m.ifc]).length} au centre de leur commune, ${cache.size} requêtes`);
