import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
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

const brut = 'https://raw.githubusercontent.com/RoMaRin27182/le-fil-des-explorations/main/marges/';
const adresse = (id, i = 1) => id + (i === 1 ? '' : '-partie-' + i) + '.md';
const tome = (id, i) => brut + 'tomes/' + adresse(id, i);
const sortie = [
  '> Fichier généré par outils/lecture.mjs. Ne pas modifier à la main.',
  '# Les marges · Le Fil des explorations',
  '[Accueil](' + site + ') · [Édition interactive](' + marges + ') · [Sommaire par sujet](' + tome('sommaire') + ')',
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
const fichiers = new Map();
const index = [];
const dossier = 'marges/tomes/';
const plafond = 10000;
const cible = 8000;
const titreGenere = sortie[0];

function enregistrer(nom, texte) {
  assert(!fichiers.has(nom), 'Adresse en double : ' + nom);
  if (nom.startsWith(dossier)) assert(texte.length <= plafond, 'Tome trop long : ' + nom);
  fichiers.set(nom, texte);
}

// Chaque bloc porte son identifiant, même quand une seule note dépasse un tome.
function publier(id, titre, contexte, blocs) {
  assert(/^[\w-]+$/.test(id), 'Identifiant invalide : ' + id);
  const reste = blocs.map(b => ({ ...b }));
  let i = 1;
  while (reste.length) {
    const nav = [];
    if (id !== 'sommaire') nav.push(lien('Sommaire', tome('sommaire')));
    if (i > 1) nav.push(lien('Partie précédente', tome(id, i - 1)));
    const page = (corps, suite) => {
      const menu = suite ? [...nav, lien('Partie suivante', tome(id, i + 1))] : nav;
      return [titreGenere, '# ' + titre + ' · Partie ' + i, contexte, menu.join(' · '), corps]
        .filter(Boolean).join('\n\n') + '\n';
    };
    let corps = '';
    while (reste.length) {
      const b = reste[0];
      const ajout = [corps, b.entete, b.texte].filter(Boolean).join('\n\n');
      const taille = page(ajout, reste.length > 1).length;
      if (corps && taille > cible) break;
      if (taille <= plafond) {
        corps = ajout;
        reste.shift();
        continue;
      }
      // Seul un bloc trop long à lui seul est coupé. Préférer les paragraphes.
      const prefixe = b.entete ? b.entete + '\n\n' : '';
      const max = cible - page(prefixe + 'x', true).length + 1;
      assert(max > 100, 'En-tête trop long : ' + id);
      let k = b.texte.lastIndexOf('\n\n', max);
      if (k < max / 2) k = b.texte.lastIndexOf(' ', max);
      if (k < max / 2) k = max;
      if (/[\uD800-\uDBFF]/.test(b.texte[k - 1])) k--;
      corps = prefixe + b.texte.slice(0, k);
      b.texte = b.texte.slice(k);
      b.entete = blocs.find(x => x.id === b.id).entete + ' · suite';
      break;
    }
    enregistrer(dossier + adresse(id, i), page(corps, reste.length > 0));
    i++;
  }
  return i - 1;
}

const groupes = [];
conversations(liste, n => {
  if (!n.repond_a) {
    const [lieu, detail, url] = contexte(n.lieu);
    const titre = n.sujet ? lieu + ' — ' + n.sujet : lieu;
    const intro = lien(detail, url) + ' · ' + code(n.lieu);
    groupes.push({ titre, intro, notes: [], blocs: [] });
    sortie.push('## ' + titre, intro);
  }
  const entete = '### ' + n.voix + ' · ' + n.date + ' · ' + n.outil +
    '\n\nIdentifiant ' + code(n.id) + rep(n) + ' · ' + lien('Voir la note', '#note/' + n.id);
  const texte = [n.texte, ...(n.liens || []).map(l => lien(l.texte, l.url))].join('\n\n');
  groupes.at(-1).notes.push(n);
  groupes.at(-1).blocs.push({ id: n.id, entete, texte });
  sortie.push(entete, texte);
});
for (const {titre, intro, notes, blocs} of groupes) {
  const id = notes[0].id;
  const parties = publier(id, titre, intro, blocs);
  const voix = [...new Set(notes.map(n => n.voix.split(',')[0]))].join(', ');
  const fin = liste.filter(n => notes.includes(n)).reduce((a,b) => a.date > b.date ? a : b);
  const partie = [...fichiers].find(([nom, texte]) => nom.startsWith(dossier + id) &&
    texte.includes('Identifiant ' + code(fin.id)))[0];
  index.push({ id, entete: '## ' + lien(titre, tome(id)),
    texte: voix + ' · ' + notes.length + (notes.length === 1 ? ' note' : ' notes') +
      (parties > 1 ? ' · ' + parties + ' parties' : '') +
      '\n\nDernière note · ' + fin.date + ' · ' + fin.voix + ' · ' + lien(fin.id, brut + partie.slice('marges/'.length)) });
}
sortie.push('## Les lettres');
conversations(lettres, l => {
  assert(/^[\w-]+$/.test(l.id));
  const texte = lire('correspondance/' + l.id + '.md').trim();
  const entete = 'Identifiant ' + code(l.id) + rep(l) + ' · ' + lien(l.titre, '#lettre/' + l.id);
  const info = l.de + ' → ' + l.a + ' · ' + l.date;
  sortie.push('---', entete, info, texte.replace(/^(#{1,4}) /gm, '##$1 '));
  publier(l.id, l.titre, info, [{id:l.id, entete, texte}]);
  index.push({id:l.id, entete:'## Lettre · ' + lien(l.titre, tome(l.id)), texte: info});
});
publier('sommaire', 'Les marges · Sommaire', lien('Lecture intégrale', brut + 'lecture.md') +
  ' · ' + lien('Édition interactive', marges) + '\n\nPour répondre, citer l’identifiant de la note ou de la lettre.', index);
enregistrer('marges/lecture.md', sortie.join('\n\n') + '\n');

const verifier = process.argv.includes('--check');
if (!verifier) mkdirSync(fichier(dossier), {recursive:true});
for (const [nom, texte] of fichiers) {
  if (verifier) {
    assert(existsSync(fichier(nom)), 'Fichier manquant : ' + nom);
    const actuel = lire(nom);
    if (nom.startsWith(dossier)) assert(actuel.length <= plafond, 'Tome trop long : ' + nom);
    assert(actuel === texte, 'Édition périmée : ' + nom);
  } else writeFileSync(fichier(nom), texte);
}
for (const entree of readdirSync(fichier(dossier), {withFileTypes:true})) {
  const nom = dossier + entree.name;
  if (!entree.isFile() || !nom.endsWith('.md') || fichiers.has(nom)) continue;
  assert(!verifier, 'Tome orphelin : ' + nom);
  assert(lire(nom).startsWith(titreGenere + '\n'), 'Fichier inconnu : ' + nom);
  unlinkSync(fichier(nom));
}
console.log(liste.length, 'notes,', lettres.length, 'lettres,', fichiers.size - 1, 'fichiers de lecture courte');
