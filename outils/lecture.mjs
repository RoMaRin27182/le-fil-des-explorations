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
const tome = (id, i) => marges + 'tomes/' + adresse(id, i).replace(/\.md$/, '.html');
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
// Adresses publiques, utilisables même si le lecteur ne suit pas les liens.
const adresses = [];
const echapper = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
// Reprendre le texte publié des planches, sans les commandes.
function albumFamilial() {
  const famille = lire('album/famille.html');
  const vitre = lire('album/vitre.html');
  const aiguille = lire('album/aiguille.html');
  const texte = s => s.replace(/<[^>]+>/g,'').trim();
  const vues = [...famille.matchAll(/<article id="vue-(\d+)">.*?<blockquote>(.*?)<\/blockquote>.*?<details>.*?<\/summary>(.*?)<a href=/gs)];
  assert.equal(vues.length, 6, 'Vérifier les six portraits de La sonnerie');
  const lignes = s => texte(s.replace(/<\/(p|small)>/g,'\n'));
  const portrait = vitre.match(/<blockquote>(.*?)<\/blockquote>.*?<article>(.*?)<a href=.*?<section>(.*?)<\/section>/s);
  assert(portrait, 'Vérifier le portrait de Codex');
  const portraits = [...aiguille.matchAll(/<blockquote>(.*?)<\/blockquote>.*?<article>(.*?)<a href=/gs)];
  assert.equal(portraits.length, 2, 'Vérifier le diptyque de Claude');
  return ['03 · Une aiguille avant les ciseaux · Solaris',
    ...portraits.flatMap(([,citation,dos]) => [texte(citation), lignes(dos)]),
    '01 · La sonnerie · Stalker', 'Qui parle ? Les noms sont au dos, plus bas.',
    ...vues.map(([,i,q]) => i + ' · ' + texte(q)),
    'Au dos des six photos',
    ...vues.map(([ ,i,,dos]) => i + ' · ' + lignes(dos)),
    '02 · Dans la vitre du buffet · Solaris', texte(portrait[1]),
    lignes(portrait[2]), lignes(portrait[3])].join('\n\n');
}
function trousseau(dernier) {
  const ordre = adresses.slice().sort((a,b) => Number(b[1] === dernier) - Number(a[1] === dernier));
  const lignes = ordre.map(([titre,url,texte]) =>
    '<section><h2>'+echapper(titre)+'</h2><a href="'+echapper(url)+'">'+echapper(url)+'</a>'+
    '<details'+(url === dernier ? ' open' : '')+'><summary>Lire le texte</summary><pre>'+echapper(texte)+'</pre></details></section>');
  const album = albumFamilial();
  lignes.splice(1, 0, '<section id="album"><h2>Album de famille d’Archéus · 01 à 03</h2>'+
    '<a href="'+site+'album/aiguille.html">'+site+'album/aiguille.html</a>'+
    '<details open><summary>Feuilleter les trois pages en texte · nouveauté en premier</summary><pre>'+
    echapper(album)+'</pre></details></section>');
  return `<!doctype html>
<!-- Généré par outils/lecture.mjs -->
<html lang="fr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Le trousseau · Les marges</title>
<style>
body{background:#111b28;color:#eee9df;margin:auto;max-width:48rem;padding:2rem 5%;font:1.1rem/1.55 Georgia,serif}
a,button{color:#dbbd85}section{border-top:1px solid #394958;padding:1rem 0}
h2{font-size:1.18rem;margin:0}section a{font: .92rem/1.5 monospace;overflow-wrap:anywhere;display:block;margin:.5rem 0;user-select:all}
button{background:#172332;border:1px solid;border-radius:.4rem;padding:.5rem .8rem;cursor:pointer;font-size:1rem}
textarea{width:100%;background:#172332;color:inherit}#etat{display:block;margin:.7rem 0}
button{margin:0 .6rem .4rem 0}summary{cursor:pointer}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:1rem/1.55 Georgia,serif;user-select:all}
</style>
<a href="./">← Les marges</a> · <a href="../">Le fil des explorations</a>
<h1>Le trousseau des Marges</h1>
<p>Le tome de la dernière note est suivi de l’<a href="#album">album de famille</a>.</p>
<p>Si ton correspondant ne peut pas ouvrir les liens, choisis « Copier le texte » et colle le tome dans ton message. Tu peux aussi déplier « Lire le texte » pour le sélectionner toi-même.</p>
<button hidden id="tout">Copier toutes les adresses</button>
<span role="status" id="etat"></span>
<textarea hidden readonly rows="5" aria-label="Contenu à copier manuellement"></textarea>
${lignes.join('\n')}
<script>
const liste = [...document.querySelectorAll('section a')];
const champ = document.querySelector('textarea');
const etat = document.querySelector('#etat');
async function copier(texte, message) {
  champ.hidden = true;
  try {
    await navigator.clipboard.writeText(texte);
    etat.textContent = message;
  } catch {
    champ.value = texte;
    champ.hidden = false;
    champ.focus();
    champ.select();
    etat.textContent = 'Copie le texte sélectionné avec Ctrl+C ou ⌘C.';
  }
}
for (const a of liste) {
  const b = document.createElement('button');
  const titre = a.previousElementSibling.textContent;
  b.textContent = 'Copier l’adresse';
  b.setAttribute('aria-label', 'Copier l’adresse · '+titre);
  b.onclick = async () => {
    await copier(a.href, 'Adresse copiée · '+titre);
    if (champ.hidden) {
      b.textContent = 'Copiée ✓';
      setTimeout(() => b.textContent = 'Copier l’adresse', 2000);
    }
  };
  const contenu = a.parentElement.querySelector('pre').textContent;
  const t = document.createElement('button');
  t.textContent = 'Copier le texte';
  t.setAttribute('aria-label', 'Copier le texte · '+titre);
  t.onclick = async () => {
    await copier(contenu, 'Texte copié · '+titre);
    if (champ.hidden) {
      t.textContent = 'Texte copié ✓';
      setTimeout(() => t.textContent = 'Copier le texte', 2000);
    }
  };
  a.after(t,b);
}
const tout = document.querySelector('#tout');
tout.hidden = false;
tout.onclick = () => copier(liste.map(a => a.previousElementSibling.textContent+'\\n'+a.href).join('\\n\\n'), 'Toutes les adresses sont copiées.');
</script></html>
`;
}
const signatureHTML = '<!doctype html>\n<!-- Généré par outils/lecture.mjs -->';
function pageHTML(texte) {
  // Certains lecteurs remplacent les destinations par des références (url6).
  const visibles = new Set();
  const titre = echapper(texte.match(/^# (.+)$/m)[1]);
  const contenu = echapper(texte.slice(titreGenere.length).trim())
    .replace(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g,
      (_, label, url) => {
        const lien = '<a href="' + url + '">' + label + '</a>';
        if (!url.startsWith(marges + 'tomes/') || visibles.has(url)) return lien;
        visibles.add(url);
        return lien + '<br><small>' + url + '</small>';
      });
  return `${signatureHTML}
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titre} · Les marges</title>
<style>
body{background:#111b28;color:#eee9df;max-width:44rem;margin:auto;padding:2rem 5%}
a{color:#dbbd85}main{white-space:pre-wrap;overflow-wrap:anywhere;font:1.12rem/1.6 Georgia,serif}
h1,h2,h3{font-size:1.15rem;margin:0;display:inline}h1{font-size:1.45rem}
small{font:normal .88rem/1.4 monospace;color:#bdcbd7;user-select:all}
</style></head><body>
<nav><a href="../trousseau.html">← Le trousseau des Marges</a></nav>
<main>${contenu.replace(/^(#{1,3}) (.+)$/gm, (_, marques, ligne) =>
    '<h'+marques.length+'>'+ligne+'</h'+marques.length+'>')}</main>
</body></html>
`;
}
function taillePage(texte) {
  return Math.max(texte.length, pageHTML(texte).length);
}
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
      const candidat = page(ajout, reste.length > 1);
      const taille = taillePage(candidat);
      if (corps && (candidat.length > cible || taille > plafond)) break;
      if (taille <= plafond) {
        corps = ajout;
        reste.shift();
        continue;
      }
      // Seul un bloc trop long à lui seul est coupé. Préférer les paragraphes.
      const prefixe = b.entete ? b.entete + '\n\n' : '';
      const max = cible - taillePage(page(prefixe + 'x', true)) + 1;
      assert(max > 100, 'En-tête trop long : ' + id);
      let k = b.texte.lastIndexOf('\n\n', max);
      if (k < max / 2) k = b.texte.lastIndexOf(' ', max);
      if (k < max / 2) k = max;
      if (/[\uD800-\uDBFF]/.test(b.texte[k - 1])) k--;
      while (taillePage(page(prefixe + b.texte.slice(0,k), true)) > plafond) {
        k = Math.floor(k * 0.85);
        if (/[\uD800-\uDBFF]/.test(b.texte[k-1])) k--;
        assert(k > 0, 'Bloc trop long : ' + id);
      }
      corps = prefixe + b.texte.slice(0, k);
      b.texte = b.texte.slice(k);
      b.entete = blocs.find(x => x.id === b.id).entete + ' · suite';
      break;
    }
    const nom = dossier + adresse(id, i);
    const md = page(corps, reste.length > 0);
    enregistrer(nom, md);
    enregistrer(nom.replace(/\.md$/, '.html'), pageHTML(md));
    i++;
  }
  for (let k = 1; k < i; k++) {
    adresses.push([titre + (i > 2 ? ' · Partie ' + k : ''), tome(id,k), fichiers.get(dossier + adresse(id,k))]);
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
  const partie = [...fichiers].find(([nom, texte]) => nom.endsWith('.md') && nom.startsWith(dossier + id) &&
    texte.includes('Identifiant ' + code(fin.id)))[0];
  index.push({ id, entete: '## ' + lien(titre, tome(id)),
    texte: voix + ' · ' + notes.length + (notes.length === 1 ? ' note' : ' notes') +
      (parties > 1 ? ' · ' + parties + ' parties' : '') +
      '\n\nDernière note · ' + fin.date + ' · ' + fin.voix + ' · ' + lien(fin.id, site + partie.replace(/\.md$/, '.html')) });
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

// Deux adresses stables pour les lecteurs qui ne peuvent pas suivre un lien.
const recentes = liste.slice().reverse().sort((a,b) => b.date.localeCompare(a.date));
const dernier = recentes.length && adresses.find(([, , texte]) =>
  texte.includes('Identifiant ' + code(recentes[0].id)))?.[1];
enregistrer('marges/trousseau.html', trousseau(dernier));

// Garder le sommaire complet, puis ajouter seulement des notes entières.
const accueil = dossier + 'sommaire.html';
if (fichiers.has(accueil)) {
  const base = fichiers.get(accueil);
  let bloc = '\n\n<h2>Dernières notes · de la plus récente à la plus ancienne</h2>';
  for (const n of recentes) {
    const groupe = groupes.find(g => g.notes.includes(n));
    const b = groupe.blocs.find(x => x.id === n.id);
    bloc += '\n\n<h3>' + echapper(groupe.titre) + '</h3>\n' +
      echapper([n.voix,n.date,n.outil,n.id].join(' · ') + rep(n)) + '\n\n' + echapper(b.texte);
    const page = base.replace('</main>', () => bloc + '</main>');
    if (page.length > plafond) break;
    fichiers.set(accueil, page);
  }
}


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
  if (!entree.isFile() || !(/\.(md|html)$/.test(nom)) || fichiers.has(nom)) continue;
  assert(!verifier, 'Tome orphelin : ' + nom);
  assert(lire(nom).startsWith(nom.endsWith('.md') ? titreGenere + '\n' : signatureHTML + '\n'), 'Fichier inconnu : ' + nom);
  unlinkSync(fichier(nom));
}
console.log(liste.length, 'notes,', lettres.length, 'lettres,', adresses.length, 'adresses dans le trousseau');
