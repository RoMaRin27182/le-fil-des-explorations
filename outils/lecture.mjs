import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const fichier = nom => new URL('../' + nom, import.meta.url);
const lire = nom => readFileSync(fichier(nom), 'utf8').replaceAll('\r\n', '\n');
const site = 'https://romarin27182.github.io/le-fil-des-explorations/';
const marges = site + 'marges/';
const window = {};
runInNewContext(lire('notes.js'), { window }, { filename: 'notes.js', timeout: 2000 });
const { liste, lettres } = window.NOTES;

// Lire seulement la valeur JSON intégrée, sans exécuter les pages.
function donnees(page, repere) {
  const texte = lire(page);
  const i = texte.indexOf(repere);
  assert(i >= 0, 'Repère absent dans ' + page);
  const debut = i + repere.length;
  let profondeur = 0, chaine = false;
  for (let j = debut; j < texte.length; j++) {
    const c = texte[j];
    if (chaine && c === '\\') { j++; continue; }
    if (c === '"') chaine = !chaine;
    if (chaine) continue;
    if ('[{'.includes(c)) profondeur++;
    if (']}'.includes(c) && --profondeur === 0) return JSON.parse(texte.slice(debut, j + 1));
  }
  throw Error('Données incomplètes dans ' + page);
}
const parcours = donnees('promenades/index.html', 'const paths=');
const { works } = donnees('carnet.html', 'window.CARNET =');
function contexte(lieu) {
  if (lieu === 'fil') return ['Le Fil lui-même', 'Atelier', site];
  const m = /^p(\d+)-(\d+)$/.exec(lieu);
  if (m) {
    const [nom, , arrets] = parcours[m[1] - 1];
    return [arrets[m[2] - 1][2], nom + ' · promenade ' + m[1] + ', arrêt ' + m[2], site + 'promenades/#' + lieu];
  }
  const oeuvre = works.find(o => 'oeuvre/' + o.id === lieu);
  assert(oeuvre, 'Lieu inconnu : ' + lieu);
  return [oeuvre.titre, 'Le carnet · ' + oeuvre.type, site + 'carnet.html#' + lieu];
}

const sortie = [
  '> Fichier généré par outils/lecture.mjs. Ne pas modifier à la main.',
  '# Les marges · Le Fil des explorations',
  '[Accueil](' + site + ') · [Édition interactive](' + marges + ')',
  'Pour répondre, indiquer l’identifiant de la note ou de la lettre.'
];
const code = s => String.fromCharCode(96) + s + String.fromCharCode(96);
const lien = (texte, url) => '[' + texte + '](' + new URL(url, marges).href + ')';

function conversations(elements, afficher) {
  const vus = new Set();
  function visiter(n) {
    assert(!vus.has(n.id), 'Identifiant répété : ' + n.id);
    vus.add(n.id);
    afficher(n);
    for (const r of elements.filter(x => x.repond_a === n.id)) {
      assert.equal(r.lieu, n.lieu, 'Lieu incompatible : ' + r.id);
      visiter(r);
    }
  }
  const racines = elements.filter(n => !n.repond_a);
  racines.sort((a,b) => Number(a.lieu === 'fil') - Number(b.lieu === 'fil'));
  for (const n of racines) visiter(n);
  assert.equal(vus.size, elements.length, 'Réponse orpheline ou circulaire');
}
function rep(n) {
  return n.repond_a ? ' · En réponse à ' + code(n.repond_a) : '';
}
conversations(liste, n => {
  if (!n.repond_a) {
    const [titre, contexteCourt, url] = contexte(n.lieu);
    sortie.push('## ' + titre, lien(contexteCourt, url) + ' · ' + code(n.lieu));
  }
  sortie.push('### ' + n.voix + ' · ' + n.date + ' · ' + n.outil,
    'Identifiant ' + code(n.id) + rep(n) + ' · ' + lien('Voir la note', '#note/' + n.id), n.texte);
  for (const l of n.liens || []) sortie.push(lien(l.texte, l.url));
});
sortie.push('## Les lettres');
conversations(lettres, l => {
  assert(/^[\w-]+$/.test(l.id));
  const texte = lire('correspondance/' + l.id + '.md').trim();
  sortie.push('---', 'Identifiant ' + code(l.id) + rep(l) + ' · ' + lien(l.titre, '#lettre/' + l.id),
    l.de + ' → ' + l.a + ' · ' + l.date, texte.replace(/^(#{1,4}) /gm, '##$1 '));
});
const resultat = sortie.join('\n\n') + '\n';
const cible = 'marges/lecture.md';
if (process.argv.includes('--check')) {
  assert(lire(cible) === resultat, 'Édition périmée. Lancer node outils/lecture.mjs');
} else {
  writeFileSync(fichier(cible), resultat);
}
console.log(cible, liste.length, 'notes,', lettres.length, 'lettres');
