// Carte simplifiée des régions métropolitaines pour le quiz → js/regions-map.js
// Source : github.com/gregoiredavid/france-geojson (contours simplifiés des régions, données IGN / Etalab, Licence Ouverte).
// Usage : node scripts/build-regions-map.mjs
import { writeFileSync } from 'node:fs';

const SRC = 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/regions-version-simplifiee.geojson';
const geo = await (await fetch(SRC)).json();

const K = Math.cos((46.5 * Math.PI) / 180); // la longitude est resserrée à cette latitude
const proj = ([lon, lat]) => [(lon + 5.3) * K * 62, (51.2 - lat) * 62];
const tol = 0.9; // en unités de la carte (≈ 0,015°) : retire les détails invisibles à cette taille

function simplify(pts, e) { // Douglas-Peucker
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)];
  let worst = 0, at = 0;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L;
    if (d > worst) { worst = d; at = i; }
  }
  return worst > e ? [...simplify(pts.slice(0, at + 1), e).slice(0, -1), ...simplify(pts.slice(at), e)] : [a, b];
}
// Un contour est fermé (premier point = dernier) : on le coupe au point le plus éloigné du départ avant de simplifier.
const ring = (r) => {
  const pts = r.map(proj).slice(0, -1);
  const far = pts.reduce((k, q, i) => (Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) > Math.hypot(pts[k][0] - pts[0][0], pts[k][1] - pts[0][1]) ? i : k), 0);
  return [...simplify(pts.slice(0, far + 1), tol).slice(0, -1), ...simplify([...pts.slice(far), pts[0]], tol).slice(0, -1)];
};
const path = (rings) => rings.map((r) => {
  const p = ring(r);
  return p.length < 4 ? '' : 'M' + p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
}).join('');

const regions = geo.features.map((f) => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  return { nom: f.properties.nom, d: polys.map(path).join('') };
});
writeFileSync('js/regions-map.js', `// Généré par scripts/build-regions-map.mjs (contours simplifiés des régions, IGN / Etalab, Licence Ouverte). Ne pas éditer à la main.\nwindow.REGIONS_MAP = ${JSON.stringify({ w: 15.3 * K * 62 + 6, h: 10 * 62, regions })};\n`);
console.log(regions.length, 'régions,', JSON.stringify(regions).length, 'octets');
