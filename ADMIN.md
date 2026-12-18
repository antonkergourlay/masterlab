# Documentation Administrateur

## 1. Objectif
Passation à une équipe de développement et de tierce maintenance applicative (TMA) de l'application web « Master Lab » : aider les étudiants de bac+3 à découvrir les Masters publics de la discipline « Lettres, sciences du langage, arts » (dont le numérique, la création et l'audiovisuel), leurs chiffres de candidature (Mon Master) et l'insertion professionnelle de leur discipline.

Le site reprend le prototype validé en SAÉ (zoning, wireframes, prototype) : mêmes écrans, même charte, même parcours. Seules les données sont réelles. **Pas de compte** (connexion, inscription, favoris, alertes, espace personnel) : le site n'a pas de base de données.

## 2. Présentation technique
- **Front-end** : HTML5, CSS3, JavaScript sans framework ni étape de build. Site statique : aucune base de données, aucun serveur applicatif.
- **Scripts classiques** (pas de modules ES) et **données embarquées** dans `js/data.js` : le site fonctionne aussi bien en double-cliquant sur `index.html` (`file://`) que sur un serveur HTTP.
- **Carte** : Leaflet 1.9.4 et leaflet.markercluster 1.5.3, fournis dans `vendor/leaflet/` (aucun CDN pour les scripts). Fond de carte : tuiles OpenStreetMap (sans clé, internet requis, attribution affichée). Les pays voisins et la mer sont voilés en gris avec le contour de la France métropolitaine (`js/france-outline.js`, généré par `node scripts/build-outline.mjs` d'après Admin Express IGN, Licence Ouverte). Google Maps n'est pas utilisé : il exige une clé API liée à un compte de facturation. Chaque formation est un point, placé sur son lieu de formation (`js/sites.js`) ou au centre de sa commune ; markercluster regroupe les points proches (`maxClusterRadius` dans `js/map.js`) et additionne leurs formations. Les zooms se font par niveaux entiers : leaflet.markercluster se désynchronise avec des niveaux fractionnaires ou `removeOutsideVisibleBounds`. Les graphiques de la fiche : l'entonnoir est en HTML/CSS ; le taux d'accès (anneau), les candidats par session et par origine (barres empilées) et l'origine des admis (hémicycle, un point = une personne, ou demi-anneau au choix) sont faits avec **ECharts 5.6.0**, fourni dans `vendor/echarts/` et chargé seulement sur `fiche.html`.
- **Charte finale** (`Charte graphique/CharteGraphiqueFinale.pdf`) : vermillon #FF5722, aubergine #4A2545, noir, blanc. Le vermillon pur (3,2:1 sur blanc) sert aux aplats, graphiques et grands textes ; texte courant et boutons utilisent `--accent` #D2400F (4,7:1, WCAG AA). **Polices** : Quicksand (titres, mises en avant), DM Sans (texte, filtres, chiffres), via Google Fonts ; sans connexion, les polices système prennent le relais. Logo et favicon : le « M » vermillon (`assets/logo.svg`, `assets/favicon.svg`).
- **Carte** : vue d'arrivée sur la France métropolitaine ; l'outre-mer et l'étranger sont placés plus loin, accessibles par le bouton « Outre-mer et étranger » ou en dézoomant.
- **Mémoire locale** : seule la sélection du comparateur est gardée dans le navigateur (`localStorage`, clé `ml_cmp`). Aucune donnée personnelle.

### Arborescence
```
index.html            accueil : photo, recherche, carte, chiffres
carte.html            carte interactive (bulles par ville, zoom, pastilles, panneau)
formations.html       liste filtrable et triable
fiche.html?id=<ifc>   fiche formation : admission, position, insertion
comparateur.html      3 formations côte à côte
quiz.html             quiz de profil (critères vérifiables)
css/style.css         feuille de style, écrite mobile first (règles de base = mobile, puis @media min-width 701 px et 1001 px) ; classes utilitaires en fin de fichier à la place des attributs style=""
js/app.js             socle commun : données, indicateurs, menu burger, comparateur, cartes
js/<page>.js          script propre à chaque page (index, carte, formations, fiche, comparateur, quiz)
js/map.js             carte Leaflet (bulles regroupées par zoom)
js/charts.js          graphiques ECharts de la fiche
js/france-outline.js  contour de la France (généré par scripts/build-outline.mjs)
js/sites.js           position fine des formations (généré par scripts/geocode-sites.mjs)
js/departements.js    noms des départements (généré par scripts/build-departements.mjs)
js/regions-map.js     contours des régions, carte du quiz (généré par scripts/build-regions-map.mjs)
js/data.js            données générées (window.MASTERLAB)
scripts/              build-data.mjs, check-data.mjs, build-outline.mjs, geocode-sites.mjs,
                      build-departements.mjs, build-regions-map.mjs
assets/               favicon, logo ; photos/accueil-repetition.jpg (photo de l'accueil)
vendor/               Leaflet, leaflet.markercluster et ECharts
```

## 3. Données
| Source | Fichier / URL | Usage |
|---|---|---|
| Mon Master 2023 | `fr-esr-mon_master_2023.csv` (data.gouv.fr) | candidatures 2023 |
| Mon Master 2024-2025 | `fr-esr-mon_master_2024-2025.csv` (data.gouv.fr) | candidatures 2024 et 2025 |
| Insertion professionnelle | `fr-esr-insertion_professionnelle-master_2010-2020.csv` | insertion 18 et 30 mois |
| API Masters-stats | `https://la-lab4ce.univ-lemans.fr/masters-stats/api/rest` | secteur disciplinaire → discipline d'insertion |
| API Découpage administratif | `https://geo.api.gouv.fr/communes` | coordonnées des villes de formation |

**Régénérer les données** (une fois par nouvelle campagne) :
```
node scripts/build-data.mjs "<dossier contenant les CSV>"
node scripts/check-data.mjs
```
Le dossier doit contenir `Données des candidatures-20261118/fr-esr-mon_master_2023.csv`, `Données des candidatures-20261118/fr-esr-mon_master_2024-2025.csv` et `fr-esr-insertion_professionnelle-master_2010-2020.csv`. Le script interroge deux API (accès internet requis, quelques minutes) ; Node 18+ suffit (testé avec Node 24). Il écrit `js/data.js`.

### Position des formations
Les villes et coordonnées de l'API Masters-stats se sont révélées incohérentes pour plusieurs formations (par exemple une formation lyonnaise placée à « Ampus »). Le script lit donc le premier lieu de formation déclaré sur Mon Master (« … - VILLE (département) ») et le géocode avec geo.api.gouv.fr. Une formation dont le lieu n'est pas lisible reste sans position : elle est listée sous la carte, jamais placée au hasard. L'outre-mer et l'étranger sont placés, mais hors de la vue d'arrivée (bouton « Outre-mer et étranger »).

Chaque formation est un point de la carte. Sa position fine (campus ou UFR nommé dans le lieu de formation) vient de `js/sites.js`, généré par `node scripts/geocode-sites.mjs` (Nominatim / OpenStreetMap, 1 requête par seconde, à relancer après un nouveau `build-data`). Une formation dont le site n'est pas trouvé reste au centre de sa commune. Les formations d'un même site sont écartées en éventail à l'écran : c'est un écart visuel, pas une position réelle. Cet éventail a une taille fixe en pixels : au zoom 8 et en dessous, les formations numérotées d'une ville ouverte retournent dans les bulles (`SOLO_ZOOM` dans `js/map.js`), sinon l'éventail couvrirait l'Europe.

### Limites à connaître
- Les candidats sont comptés **par formation** ; ne jamais additionner des candidats de formations différentes sans dire « candidatures ».
- 2023 : une seule phase d'admission, pas de BUT séparé. 2024-2025 : phases principale et complémentaire. Les comparaisons entre sessions utilisent la phase principale et l'indiquent.
- Le **taux d'accès** affiché par le prototype est calculé par le site : propositions ÷ candidats de la phase principale. Ce n'est pas un taux officiel ni une probabilité d'admission. Une infobulle « ? » le rappelle partout. Le filtre « taux d'accès minimum » compare le taux arrondi, celui qui est affiché : une formation affichée à 10 % reste avec le filtre « 10 % et plus ». Pour l'alternance, les propositions dépendent des contrats d'apprentissage : taux naturellement bas.
- L'**insertion** est publiée par établissement × discipline (jamais par formation), pour des promotions jusqu'en 2020. Les valeurs « ns » sont stockées en `null` et affichées « n.d. », jamais à zéro. Chaque affichage précise « discipline de l'établissement » et l'année de promotion.
- Non disponibles dans les données ouvertes, donc **absents du site** : programme détaillé, métiers visés, loyers et coût de la vie, frais, échéances Mon Master. Comptes, favoris et alertes sont abandonnés (pas de base de données). Le prototype affichait des valeurs d'exemple pour ces éléments ; elles ont été retirées.
- Seules les formations sans aucune position restent hors carte (listées dans le panneau).

### Écarts avec le prototype
| Prototype | Site actuel | Pourquoi |
|---|---|---|
| Champ « Métier visé » | Champ « Mention » | aucune donnée ne relie une formation à des métiers |
| « Taux d'accès » | idem + définition en infobulle | l'indicateur est calculé, pas officiel |
| Quiz avec pourcentage de compatibilité | « X critères sur Y » et lesquels | un pourcentage serait inventé |
| Loyer, budget, frais, échéances | retirés | non disponibles |
| Connexion, inscription, favoris, alertes, Mon espace | retirés | pas de base de données |
| Insertion « par formation » | discipline × établissement, ≤ 2020 | granularité réelle de la source |

## 4. Déploiement
1. Cloner le dépôt : `git clone https://github.com/antonkergourlay/masterlab.git`
2. Ouvrir `index.html` dans le navigateur, **ou** lancer un serveur : `npm start` (équivaut à `npx http-server -c-1 -p 5500 .`) puis ouvrir `http://localhost:5500`. L'extension *Live Server* de VSCode convient aussi. En ouvrant `index.html` directement (`file://`), la carte n'a pas de fond détaillé (contour de la France et bulles seulement) : OpenStreetMap refuse les requêtes sans en-tête `Referer`. Utiliser un serveur pour avoir le fond.
3. Production : copier le dépôt (sans `node_modules/` ni `scripts/`) sur un hébergement statique. Aucun `npm install` n'est nécessaire ; il ne sert à rien pour le site (Leaflet et ECharts sont déjà dans `vendor/`).

## 5. Configuration
- **Périmètre** : la discipline officielle « Lettres, sciences du langage, arts » (colonne Discipline des fichiers Mon Master), soit 22 mentions. Constantes `DISCIPLINE` et `GROUPES` de `scripts/build-data.mjs` : chaque mention est rangée dans un groupe (Numérique, création et audiovisuel ; Arts visuels et création artistique ; Spectacle vivant et musique ; Lettres, langage et langues ; Patrimoine et industries culturelles) et reçoit son libellé affiché. Ces libellés et groupes sont écrits dans `js/data.js` (`meta.mentions`, `meta.groupes`). Aucun filtre par défaut : l'utilisateur filtre par groupe ou par mention. Les mentions « Audiovisuel, médias interactifs numériques, jeux » et « Humanités numériques » ne sont pas dans cette discipline : elles ne sont plus affichées.
- **Disciplines d'insertion** : déduites des secteurs du périmètre via `insDiscId` de l'API ; pour ce périmètre, une seule (disc06 Lettres, langues, arts).
- **Carte** : les formations proches à l'écran sont regroupées en une bulle (`maxClusterRadius` dans `js/map.js`) ; le zoom se fait avec Ctrl + molette (⌘ aussi accepté), pincement ou boutons + et −, la molette seule fait défiler la page ; un cran de molette change le zoom d'un niveau au plus.
- **Mouvements de la carte** (`js/map.js`) : un clic sur une bulle ou l'ouverture d'une ville centre leurs formations avec une marge (`goTo`). Un écart de moins de 4 niveaux se fait en zoom animé (les bulles s'ouvrent à l'écran) ; au-delà, la carte s'envole (`flyTo`) et les points sont masqués pendant le vol (classe `flying`), pour ne pas faire défiler des centaines de points non regroupés. Un clic sur un point ne déplace la carte que s'il touche le bord.
- **Recherche par mots-clés** (`matches` dans `js/app.js`) : accents, casse et tirets ignorés ; les petits mots (le, la, de, du, des, et, en…) sont ignorés, sauf si la recherche ne contient qu'eux ; chaque mot tapé doit commencer un mot de la formation, ou en être le même mot au pluriel près, ou à une faute de frappe près (mots de 5 lettres et plus). Les champs mots-clés et zone proposent des suggestions.
- **Session de référence** : `LAST` dans `js/app.js` (2025).

## 6. Conception (composants)
- **`js/app.js`** : données et indicateurs (`DATA`, `sessionOf`, `taux`, `insVal`), recherche (`filterMasters`), mise en forme (`fmt`, `pc`, `eur`, absent → « n.d. »), menu burger, comparateur (3 au plus), composant carte de formation (`card`), regroupement par ville (`byCity`). L'en-tête et le pied de page sont écrits dans chaque fichier HTML (à modifier dans les 7 pages) ; seule la date des données du pied de page est remplie par le JS.
- **`js/map.js`** : `createMap(el, onClick, onView)` renvoie `{ map, update({ villes, city, sel, numbers }), zoomBy, home, fitTo, world, isWorld }`. L'état de la carte est dans l'adresse (`#Ville/<ifc>`) : au retour d'une fiche, le zoom est retrouvé.
- **Pages** : chaque HTML charge `vendor/leaflet/` (si carte), `js/data.js` (sauf les mentions légales), `js/app.js`, puis son script `js/<page>.js` (aucun script en ligne dans le HTML). `fiche.html` charge aussi `vendor/echarts/echarts.min.js` et `js/charts.js` ; sans identifiant connu, elle affiche « Formation introuvable ».
- **`js/charts.js`** : `drawAccessRate`, `drawCandidatesBySession`, `drawAdmittedOrigins` (rendu SVG, redessin au redimensionnement, animations coupées si `prefers-reduced-motion`). La description lue par les lecteurs d'écran est l'`aria-label` français du conteneur. L'attribut `_echarts_instance_` posé par ECharts est retiré (refusé par le validateur W3C). `originGroups()` regroupe les origines (BUT, Licence, Master, Autres) pour toute la fiche.
- **Scripts classiques, sans `fetch` ni `type="module"`** : choix voulu. Les navigateurs bloquent `fetch` et les modules ES quand la page est ouverte en `file://` (double-clic sur `index.html`). Les données sont donc chargées par un `<script src="js/data.js">` (fichier généré par `scripts/build-data.mjs`, jamais édité à la main) et partagées par des variables globales. Si le site passe un jour sur un serveur, `data.js` pourra devenir un fichier JSON chargé avec `fetch`.
- **Accessibilité** : lien d'évitement, focus visible, `aria-live` sur le panneau de la carte, liste de villes alternative à la carte, tableaux pour l'insertion, aide « ? » au clavier (bouton `help()`), menu burger avec `aria-expanded` et `aria-controls`, en-têtes de tableau `th scope`, focus replacé sur le titre à chaque question du quiz. HTML validé W3C après exécution du JS (le 17/12/2026 : toutes les pages et les états ouverts de la carte, du comparateur et du quiz ; revalidé le 18/12/2026 : toutes les pages).

- **Mise en forme du code** : `npm run format` (Prettier, réglages dans `.prettierrc.json`) : une déclaration CSS et une instruction JS par ligne.

## 7. Roadmap
- **Sprint 2 (09/11 - 20/11)** : prototype v1 fonctionnel sur données réelles, documentation administrateur v1, spécification des visualisations v1.
- **Sprint 3 (07/12 - 18/12)** : version 2 (tests utilisateurs, affinage des visualisations, retours).
- **Sprint 4 (11/01 - 15/01)** : version finale et archive du code sur Umtice. Soutenances la semaine du 18/01.
- Pistes : graphique de l'insertion sur la fiche, élargir le périmètre.

## 8. Suivi des bugs
- **Statut actuel** : aucun bug bloquant connu à la date de cette version. Contrôle des données : `node scripts/check-data.mjs`.
- Non vérifié : lecteurs d'écran, Firefox et Safari, téléphone réel.
- Les bugs sont suivis dans les *issues* du dépôt GitHub.

## Fichiers générés pour le quiz et la recherche

- `js/regions-map.js` : contours simplifiés des 13 régions métropolitaines (carte du quiz). `node scripts/build-regions-map.mjs` (source : france-geojson, IGN / Etalab, Licence Ouverte).
- `js/departements.js` : noms des départements, pour la recherche par zone et ses suggestions. `node scripts/build-departements.mjs` (geo.api.gouv.fr).
- Ne pas les éditer à la main.
