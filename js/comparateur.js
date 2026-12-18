// Lignes : libellé, valeur affichée, valeur à comparer (plus haut = en bleu) ou null si non comparable.
const rows = [
  ['Établissement', (m) => esc(m.etab), null],
  ['Ville', (m) => esc(m.ville || ND), null],
  ['Mention', (m) => esc(mentionLabel(m.mention)), null],
  ['Places', (m) => fmt(sessionOf(m).places), (m) => sessionOf(m).places],
  ['Candidats', (m) => fmt(sessionOf(m).candidatsPP), null],
  ['Taux d’accès', (m) => pc(taux(m)), (m) => taux(m)],
  ['Alternance', (m) => (m.alternance ? 'Oui' : 'Non'), null], // pas de « plus haut » : ce n'est pas un chiffre
  ['Insertion à 18 mois (discipline)', (m) => pc(insVal(m, 18, 'insertion')), (m) => insVal(m, 18, 'insertion')],
  [
    'Salaire net médian à 18 mois (discipline)',
    (m) => eur(insVal(m, 18, 'salaireNet')),
    (m) => insVal(m, 18, 'salaireNet'),
  ],
];

const MAX_PICK = 25; // résultats affichés : au-delà, on invite à affiner la recherche
const pick = { mention: '', alt: false };
const panel = $('#pick-panel'),
  menu = $('#pm-list');

/** Menu des mentions : rangées par groupe, une seule à la fois. */
menu.innerHTML =
  '<button type="button" data-m="">Toutes les mentions</button>' +
  Object.entries(GROUPES)
    .map(([g, gl]) => {
      const items = Object.entries(MENTIONS).filter(([k]) => MASTERS.some((m) => m.mention === k && m.groupe === g));
      return (
        `<p class="pick-grp">${esc(gl)}</p>` +
        items.map(([k, v]) => `<button type="button" data-m="${esc(k)}">${esc(v)}</button>`).join('')
      );
    })
    .join('');

/** Ouvre ou ferme un panneau flottant (résultats ou mentions) : un seul à la fois. */
function toggle(el, open) {
  if (open) (el === panel ? menu : panel).classList.remove('open');
  el.classList.toggle('open', open);
  $('#pq').setAttribute('aria-expanded', panel.classList.contains('open'));
  $('#pm-btn').setAttribute('aria-expanded', menu.classList.contains('open'));
}
const closeAll = () => {
  toggle(panel, false);
  toggle(menu, false);
};

/** Barre unique : texte (mots-clés, ville, établissement, région), mention, alternance ; résultats triés A → Z. */
function renderPicker(list) {
  const full = list.length >= 3;
  // Pas de « disabled » : un champ désactivé ne reçoit aucun clic, on ne pourrait pas expliquer pourquoi il est bloqué
  ['#pq', '#pm-btn', '#pa'].forEach((sel) => $(sel).setAttribute('aria-disabled', full));
  $('#pq').readOnly = full;
  $('#pq').placeholder = full
    ? 'Comparateur plein (3 au plus) : retire une formation pour en ajouter'
    : 'Ajouter : mot-clé, ville, région…';
  $('#pm-label').textContent = pick.mention ? mentionLabel(pick.mention) : 'Mention';
  $('#pm-btn').classList.toggle('on', !!pick.mention);
  $('#pa').setAttribute('aria-pressed', pick.alt);
  $$('#pm-list [data-m]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === pick.mention));
  if (full) {
    closeAll();
    return;
  }
  const res = filterMasters({ q: $('#pq').value, mention: pick.mention, alt: pick.alt })
    .filter((m) => !list.includes(m))
    .sort((a, b) => nom(a).localeCompare(nom(b), 'fr') || (a.ville || '').localeCompare(b.ville || '', 'fr'));
  $('#pick-count').textContent = res.length ? `${res.length} formation${res.length > 1 ? 's' : ''}` : 'Aucun résultat';
  $('#pick-list').innerHTML = res.length
    ? res
        .slice(0, MAX_PICK)
        .map(
          (m) => `<li><button type="button" class="pick-item" data-add="${esc(m.ifc)}">
        <span class="pick-name">${esc(nom(m))}</span>
        <span class="pick-meta">${m.ville ? `<span class="chip">${esc(m.ville)}</span>` : ''}<span class="muted">${esc(m.etab || '')}${m.alternance ? ' · alternance' : ''}</span></span></button></li>`,
        )
        .join('') +
      (res.length > MAX_PICK
        ? `<li class="pick-more">${res.length - MAX_PICK} autres : tape un mot-clé ou choisis une mention pour affiner.</li>`
        : '')
    : '<li class="pick-more">Essaie un autre mot-clé ou retire un filtre.</li>';
}
const refresh = () => renderPicker(cmps().map(byId).filter(Boolean));
const isFull = () => cmps().length >= 3;
/** Clic sur la recherche alors que le comparateur est plein : on explique et on propose d'en retirer une. */
function explainFull() {
  toast(
    'Comparateur plein : 3 formations au plus. Retire une formation pour en ajouter une autre.',
    cmps().map((id) => {
      const m = byId(id);
      return {
        label: `Retirer ${mentionLabel(m.mention)}${m.ville ? ` (${m.ville})` : ''}`,
        primary: false,
        run: () => {
          store.set(
            'cmp',
            cmps().filter((x) => x !== id),
          );
          syncButtons();
          document.dispatchEvent(new Event('ml:change'));
          $('#pq').focus();
        },
      };
    }),
  );
}
// Capture : passe avant les écouteurs qui ouvrent la liste
['#pq', '#pm-btn', '#pa', '#pick-go'].forEach((sel) =>
  $(sel).addEventListener(
    'click',
    (e) => {
      if (!isFull()) return;
      e.stopImmediatePropagation();
      explainFull();
    },
    true,
  ),
);
let pickTimer;
$('#pq').addEventListener('input', () => {
  toggle(panel, true);
  clearTimeout(pickTimer);
  pickTimer = setTimeout(refresh, 200);
});
$('#pq').addEventListener('click', () => toggle(panel, true));
$('#pq').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') toggle(panel, true);
});
$('#pick-go').addEventListener('click', () => {
  $('#pq').focus();
  toggle(panel, true);
});
$('#pm-btn').addEventListener('click', () => toggle(menu, !menu.classList.contains('open')));
menu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-m]');
  if (!b) return;
  pick.mention = b.dataset.m;
  refresh();
  toggle(panel, true); // referme le menu des mentions et montre les résultats filtrés
});
$('#pa').addEventListener('click', () => {
  pick.alt = !pick.alt;
  refresh();
  toggle(panel, true);
});
$('#pick-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-add]');
  if (!b) return;
  store.set('cmp', [...cmps(), b.dataset.add]);
  $('#pq').value = '';
  closeAll();
  render();
  $('#pq').focus(); // le bouton cliqué disparaît : le focus revient à la recherche
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('#picker')) closeAll();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#picker .open')) {
    closeAll();
    $('#pq').focus();
  }
});

function render() {
  const list = cmps().map(byId).filter(Boolean);
  renderPicker(list);

  if (!list.length) {
    $('#out').innerHTML = `<div class="card col items-start"><h2 class="h3">Ton comparateur est vide</h2>
      <p>Ajoute des formations avec la barre de recherche ci-dessus, ou avec le bouton « Comparer » de la liste, de la carte ou d’une fiche.</p>
      <a class="btn p" href="formations.html">Parcourir les formations</a></div>`;
    return;
  }
  // Pour chaque chiffre (plus haut = mieux) : meilleure et plus faible valeur, seulement s'il y a un écart
  const extremes = rows.map(([, , v]) => {
    const vals = v && list.length > 1 ? list.map(v).filter((x) => x != null) : [];
    return vals.length > 1 && new Set(vals).size > 1 ? { best: Math.max(...vals), worst: Math.min(...vals) } : null;
  });
  $('#out').innerHTML = `<table class="cmp" style="min-width:${200 + list.length * 200}px">
    <thead><tr><th scope="col">Formation</th>${list
      .map(
        (m) => `<th scope="col"><div class="col gap-8">
      <a href="fiche.html?id=${esc(m.ifc)}" class="font-bold">${esc(nom(m))}</a>
      <button class="btn ghost self-start px-0" data-cmp="${esc(m.ifc)}">Retirer</button></div></th>`,
      )
      .join('')}</tr></thead>
    <tbody>${rows
      .map(
        ([l, show, v], i) =>
          `<tr><th scope="row">${l}</th>${list
            .map((m) => {
              const value = v?.(m);
              const top = extremes[i] && value === extremes[i].best;
              const low = extremes[i] && value === extremes[i].worst;
              const badge = top
                ? '<span class="yn y">Meilleur</span>'
                : low
                  ? '<span class="yn n">Plus faible</span>'
                  : '';
              return `<td class="${top ? 'best' : low ? 'worst' : ''}"><span class="cmp-cell">${show(m)}${badge}</span></td>`;
            })
            .join('')}</tr>`,
      )
      .join('')}</tbody>
  </table>`;
  syncButtons();
  $$('#out [data-cmp]').forEach((b) => (b.textContent = 'Retirer ×'));
}
document.addEventListener('ml:change', render);
render();
