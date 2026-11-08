// Détection de doublons EXACTS avec la banque existante, avant insertion.
// Seule une normalisation (casse, accents, ponctuation, espaces) est
// appliquée : zéro faux positif. Le périmètre est limité à la matière de
// la question importée/générée — le cas le plus fréquent.

function normaliserEnonce(enonce) {
  return String(enonce || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // retire les accents
    .replace(/[^a-z0-9\s]/g, ' ')     // retire la ponctuation
    .replace(/\s+/g, ' ')
    .trim();
}

// --- Doublons approximatifs -------------------------------------------------
// Un énoncé légèrement différent (faute d'OCR, mot en plus) échappe à la
// détection exacte. On mesure la similarité par trigrammes de caractères
// (coefficient de Dice). Garde-fou : deux énoncés dont les nombres diffèrent
// ne sont JAMAIS similaires (« 12 + 5 » n'est pas « 12 + 6 »).
const SEUIL_SIMILARITE = Number(process.env.DOUBLON_SEUIL_SIMILARITE || 0.9);

function trigrammes(cle) {
  const texte = `  ${cle} `;
  const ensemble = new Set();
  for (let i = 0; i < texte.length - 2; i += 1) ensemble.add(texte.slice(i, i + 3));
  return ensemble;
}

// Seuls les nombres « seuls » comptent : le 0 de « Fas0 » (faute d'OCR) n'en est pas un.
function nombres(cle) {
  return cle.split(' ').filter((mot) => /^\d+$/.test(mot)).sort().join(',');
}

function empreinte(enonce) {
  const cle = normaliserEnonce(enonce);
  return { cle, tri: trigrammes(cle), nombres: nombres(cle) };
}

function similarite(a, b) {
  if (a.nombres !== b.nombres) return 0;
  if (a.cle.length < 15 || b.cle.length < 15) return a.cle === b.cle ? 1 : 0; // trop court pour comparer
  let commun = 0;
  for (const t of a.tri) if (b.tri.has(t)) commun += 1;
  return (2 * commun) / (a.tri.size + b.tri.size);
}

function chercherSimilaire(empreinteQuestion, candidats) {
  let meilleur = null;
  for (const c of candidats) {
    const score = similarite(empreinteQuestion, c.empreinte);
    if (score >= SEUIL_SIMILARITE && (!meilleur || score > meilleur.score)) meilleur = { id: c.id, score };
  }
  return meilleur;
}

// Sépare une liste de questions en { uniques, doublons } en les comparant
// aux énoncés déjà présents dans la banque (validés, en attente, modifiés).
async function filtrerDoublons(client, questions, matiereId) {
  const existantes = await client.query(
    `SELECT id, enonce FROM questions
     WHERE matiere_id = $1 AND statut IN ('validee', 'en_attente', 'modifiee')`,
    [matiereId]
  );

  const index = new Map();
  const candidats = [];
  for (const ligne of existantes.rows) {
    index.set(normaliserEnonce(ligne.enonce), ligne.id);
    candidats.push({ id: ligne.id, empreinte: empreinte(ligne.enonce) });
  }

  const uniques = [];
  const doublons = [];
  // Questions proches d'une autre déjà connue : conservées (la validation humaine
  // tranche) mais signalées, jamais supprimées automatiquement.
  const similaires = [];
  for (const q of questions) {
    const cle = normaliserEnonce(q.enonce);
    if (index.has(cle)) {
      doublons.push({ enonce: q.enonce, question_existante_id: index.get(cle) });
    } else {
      const emp = empreinte(q.enonce);
      const proche = chercherSimilaire(emp, candidats);
      if (proche) {
        q.doublon_probable_de = proche.id;
        similaires.push({ enonce: q.enonce, question_existante_id: proche.id, similarite: Math.round(proche.score * 100) / 100 });
      }
      index.set(cle, null);
      candidats.push({ id: null, empreinte: emp });
      uniques.push(q);
    }
  }
  return { uniques, doublons, similaires };
}

module.exports = { normaliserEnonce, filtrerDoublons, similarite, empreinte };
