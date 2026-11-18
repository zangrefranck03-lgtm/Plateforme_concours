// Retrouve la page d'origine de chaque question extraite, à partir des
// repères « [Page N] » insérés dans le texte par l'extraction. Permet à la
// validation humaine d'afficher la page source à côté de la question.

const REPERE_PAGE = /^\[Page\s+(\d+)\]\s*$/im;

function normaliser(texte) {
  return String(texte || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Découpe le texte en pages normalisées : [{ numero, texte }].
function decouperPages(texte) {
  const pages = [];
  let courant = null;
  for (const ligne of String(texte || '').split(/\r?\n/)) {
    const repere = ligne.match(REPERE_PAGE);
    if (repere) {
      if (courant) pages.push(courant);
      courant = { numero: Number(repere[1]), lignes: [] };
    } else if (courant) {
      courant.lignes.push(ligne);
    }
  }
  if (courant) pages.push(courant);
  return pages.map((p) => ({ numero: p.numero, texte: ` ${normaliser(p.lignes.join(' '))} ` }));
}

// Retire les repères de page du texte, pour qu'ils ne se glissent pas dans
// un énoncé quand une question change de page.
function retirerReperesPage(texte) {
  return String(texte || '').replace(/^\[Page\s+\d+\]\s*$\n?/gim, '');
}

// Renseigne q.page_source (« p.N ») pour chaque question dont le début
// d'énoncé est retrouvé dans une page. Les questions sont en général dans
// l'ordre du document : on repart de la dernière page trouvée pour aller vite,
// puis on retombe sur une recherche complète. Sans repères, rien n'est modifié.
function attribuerPages(questions, texteAvecReperes) {
  const pages = decouperPages(texteAvecReperes);
  if (pages.length === 0) return 0;
  let derniere = 0;
  let attribuees = 0;
  for (const q of questions) {
    const mots = normaliser(q.enonce).split(' ').filter(Boolean);
    if (mots.length < 3) continue;
    // Du plus long (10 mots) au plus court (4 mots) : tolère une faute d'OCR tardive.
    let trouvee = -1;
    for (const longueur of [10, 7, 5, 4]) {
      if (mots.length < Math.min(longueur, 4)) continue;
      const extrait = ` ${mots.slice(0, longueur).join(' ')} `;
      const ordre = [...pages.keys()].slice(derniere).concat([...pages.keys()].slice(0, derniere));
      trouvee = ordre.find((i) => pages[i].texte.includes(extrait));
      if (trouvee !== undefined && trouvee !== -1) break;
      trouvee = -1;
    }
    if (trouvee !== -1) {
      derniere = trouvee;
      q.page_source = `p.${pages[trouvee].numero}`;
      attribuees += 1;
    }
  }
  return attribuees;
}

module.exports = { attribuerPages, retirerReperesPage, decouperPages };
