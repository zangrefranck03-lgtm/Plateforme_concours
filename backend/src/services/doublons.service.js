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

// Sépare une liste de questions en { uniques, doublons } en les comparant
// aux énoncés déjà présents dans la banque (validés, en attente, modifiés).
async function filtrerDoublons(client, questions, matiereId) {
  const existantes = await client.query(
    `SELECT id, enonce FROM questions
     WHERE matiere_id = $1 AND statut IN ('validee', 'en_attente', 'modifiee')`,
    [matiereId]
  );

  const index = new Map();
  for (const ligne of existantes.rows) {
    index.set(normaliserEnonce(ligne.enonce), ligne.id);
  }

  const uniques = [];
  const doublons = [];
  for (const q of questions) {
    const cle = normaliserEnonce(q.enonce);
    if (index.has(cle)) {
      doublons.push({ enonce: q.enonce, question_existante_id: index.get(cle) });
    } else {
      index.set(cle, null);
      uniques.push(q);
    }
  }
  return { uniques, doublons };
}

module.exports = { normaliserEnonce, filtrerDoublons };
