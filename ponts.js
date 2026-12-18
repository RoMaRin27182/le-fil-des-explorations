/* Les ponts entre le carnet et les promenades.
 *
 * Ce fichier est la seule couture entre les deux maisons : le carnet (carnet.html)
 * et les promenades de Codex (promenades/index.html). Il ne contient aucun extrait
 * et ne modifie aucune donnée de l'une ou l'autre maison.
 *
 * Pour ajouter un pont, il suffit d'ajouter une ligne dans PONTS ci-dessous :
 *   promenade : numéro de la promenade (1 = la première, dans l'ordre de `paths`)
 *   oeuvre    : identifiant de la fiche dans le carnet (champ `id` de window.CARNET.works)
 *   verbe     : comment l'œuvre est présente dans la promenade —
 *               « part »    on y part de…
 *               « croise »  on y croise…
 *               « revient » on y revient à…
 *               « aboutit » on y aboutit à…
 *   arrets    : les arrêts de la promenade où l'œuvre se trouve (numérotés à partir de 1)
 *   note      : une phrase qui dit le paysage que cette porte ouvre
 *
 * Grammaire des liens : l'Architecte. Notes des portes : le Gardien des traces.
 */
(function () {
  const PROMENADES = [
    'À qui appartient une expression ?',
    'Des tours de corde au petit « me »',
    'Ce qui passe par la voix',
    'Qui parle quand je dis « je » ?'
  ];

  const OEUVRES = {
    'recent-1': 'Westworld',
    'recent-9': 'Diaspora'
  };

  const PONTS = [
    { promenade: 1, oeuvre: 'recent-1', verbe: 'part', arrets: [1, 2],
      note: 'Une petite moue devant les libertés prises par les scénaristes.' },
    { promenade: 2, oeuvre: 'recent-9', verbe: 'part', arrets: [1, 2],
      note: 'Un nœud qui se met à sentir les tours de corde dont il est fait.' },
    { promenade: 2, oeuvre: 'recent-1', verbe: 'croise', arrets: [3],
      note: 'Ce qui subsiste lorsque la mémoire et le corps deviennent interchangeables.' },
    { promenade: 4, oeuvre: 'recent-1', verbe: 'revient', arrets: [1, 2, 3, 4],
      note: 'Une conversation sur les hôtes qui finit par interroger ses propres interlocuteurs.' }
  ];

  const CLE = 'fil.marque-page.1';
  const racine = new URL('.', document.currentScript.src);
  const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

  function verbe(v, titre) {
    const voyelle = /^[aeiouyhàâéèêîôœ]/i.test(titre);
    return {
      part: 'on y part ' + (voyelle ? 'd’' : 'de ') + titre,
      croise: 'on y croise ' + titre,
      revient: 'on y revient à ' + titre,
      aboutit: 'on y aboutit à ' + titre
    }[v] || titre;
  }

  const versPromenade = (p, a) => new URL('promenades/#p' + p + '-' + a, racine).href;
  const versFiche = id => new URL('carnet.html#oeuvre/' + id, racine).href;

  /* Côté carnet : la section « Promenades qui passent par ici » d'une fiche. */
  function fiche(id) {
    const ponts = PONTS.filter(x => x.oeuvre === id);
    if (!ponts.length) return '';
    return '<h3>Promenades qui passent par ici</h3><div class="ponts">' + ponts.map(x =>
      '<a class="pont" href="' + versPromenade(x.promenade, x.arrets[0]) + '">' +
      '<span class="pont-verbe">' + esc(verbe(x.verbe, OEUVRES[x.oeuvre])) + '</span>' +
      '<strong>' + esc(PROMENADES[x.promenade - 1]) + '</strong>' +
      '<span class="pont-note">' + esc(x.note) + '</span></a>').join('') + '</div>';
  }

  /* Côté promenade : les retours discrets vers les fiches, pour un arrêt donné. */
  function retours(p, a) {
    return PONTS.filter(x => x.promenade === p && x.arrets.includes(a))
      .map(x => ({ titre: OEUVRES[x.oeuvre], href: versFiche(x.oeuvre) }));
  }

  /* Le marque-page : un seul, celui de la dernière lecture. */
  function lire() {
    try { return JSON.parse(localStorage.getItem(CLE) || 'null'); } catch { return null; }
  }
  function marquer(m) {
    try { localStorage.setItem(CLE, JSON.stringify(Object.assign({ quand: Date.now() }, m))); } catch {}
  }
  function lien(m) {
    if (!m) return null;
    if (m.promenade) return new URL('promenades/#p' + m.promenade + '-' + m.arret, racine).href;
    if (m.conversation != null) return new URL('promenades/#c' + (m.conversation + 1) + '-' + (m.extrait + 1), racine).href;
    return null;
  }

  /* Les trois crochets posés dans promenades/index.html.
   * Ils utilisent les noms de la page de Codex (db, paths, v, btn, read, walk, home, state)
   * sans rien y changer. */
  const promenade = {
    /* À la fin de read() : adresse de la page, marque-page, retours vers les fiches. */
    lu(i, j, w, article) {
      const p = w ? w[0] + 1 : null, a = w ? w[1] + 1 : null;
      history.replaceState(null, '', w ? '#p' + p + '-' + a : '#c' + (i + 1) + '-' + (j + 1));
      marquer(w
        ? { promenade: p, arret: a, sur: paths[w[0]][2].length, titre: w[2], parcours: paths[w[0]][0], y: 0 }
        : { conversation: i, extrait: j, titre: db[i].title, y: 0 });
      if (!w) return;
      const r = retours(p, a);
      if (!r.length) return;
      const ligne = document.createElement('p');
      ligne.className = 'tag retour-fiche';
      ligne.innerHTML = r.map(x => '<a href="' + x.href + '">↩ ' + esc(x.titre) + ', sa fiche dans le carnet</a>').join('　·　');
      (article.querySelector('p.tag') || article.firstChild).after(ligne);
    },
    /* À la fin de home() : la carte « Reprendre la lecture ». */
    accueil() {
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      const m = lire();
      if (!m || !(m.promenade || m.conversation != null)) return;
      const intro = v.querySelector('p');
      const carte = m.promenade
        ? btn('<small>REPRENDRE LA LECTURE</small><b>' + esc(m.titre) + '</b>Promenade ' + m.promenade + ', arrêt ' + m.arret + ' sur ' + m.sur + ' · ' + esc(m.parcours),
            () => promenade.reprendre(m), 'card')
        : btn('<small>REPRENDRE LA LECTURE</small><b>' + esc(m.titre) + '</b>Extrait ' + (db[m.conversation].rows.length - m.extrait) + ' sur ' + db[m.conversation].rows.length,
            () => promenade.reprendre(m), 'card');
      carte.classList.add('reprendre');
      intro ? intro.after(carte) : v.append(carte);
    },
    reprendre(m) {
      const y = m.y || 0;
      if (m.promenade) walk(m.promenade - 1, m.arret - 1); else read(m.conversation, m.extrait);
      requestAnimationFrame(() => window.scrollTo(0, y));
    },
    /* Au chargement : si l'adresse désigne un arrêt, on s'y rend ; sinon, accueil. */
    arrivee() {
      const aller = () => {
        const h = location.hash.match(/^#([pc])(\d+)-(\d+)$/);
        if (!h) return false;
        const x = +h[2] - 1, y = +h[3] - 1;
        if (h[1] === 'p' && paths[x] && paths[x][2][y]) {
          const m = lire();
          if (m && m.promenade === x + 1 && m.arret === y + 1) promenade.reprendre(m); else walk(x, y);
          return true;
        }
        if (h[1] === 'c' && db[x] && db[x].rows[y]) {
          const m = lire();
          if (m && m.conversation === x && m.extrait === y) promenade.reprendre(m); else read(x, y);
          return true;
        }
        return false;
      };
      window.addEventListener('hashchange', () => aller());
      let attente;
      window.addEventListener('scroll', () => {
        clearTimeout(attente);
        attente = setTimeout(() => {
          const m = lire();
          if (state === 'read' && m) marquer(Object.assign(m, { y: Math.round(window.scrollY) }));
        }, 250);
      }, { passive: true });
      return aller();
    }
  };

  window.PONTS = { fiche, retours, marque: { lire, marquer, lien }, promenade, PROMENADES };
})();
