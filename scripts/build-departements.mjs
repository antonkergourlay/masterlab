// Noms des départements (code → nom) pour la recherche par zone → js/departements.js
// Source : API Découpage administratif, geo.api.gouv.fr (Licence Ouverte). Usage : node scripts/build-departements.mjs
import { writeFileSync } from 'node:fs';

const list = await (await fetch('https://geo.api.gouv.fr/departements?fields=nom,code')).json();
const depts = Object.fromEntries(list.map((d) => [d.code, d.nom]));
writeFileSync('js/departements.js', `// Généré par scripts/build-departements.mjs (geo.api.gouv.fr, Licence Ouverte). Ne pas éditer à la main.\nwindow.DEPTS = ${JSON.stringify(depts)};\n`);
console.log(Object.keys(depts).length, 'départements');
