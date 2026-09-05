const pool = require('../config/db');
const { extraireTexte } = require('./extraction.service');
const { parserQuestions } = require('./parseur.service');
const { extraireQuestionsIA } = require('./ia.service');
const { enregistrerQuestions } = require('./questions.service');
const { filtrerDoublons } = require('./doublons.service');

// Résout le rattachement (matière → niveau, sous-thème) d'une source, en
// retombant sur le sous-thème cible si la matière directe n'est pas renseignée.
async function resoudreRattachement(src) {
  let matiereId = src.matiere_id;
  if (!matiereId && src.sous_theme_cible_id) {
    const st = await pool.query('SELECT matiere_id FROM sous_themes WHERE id = $1', [src.sous_theme_cible_id]);
    matiereId = st.rows[0]?.matiere_id || null;
  }
  if (!matiereId) {
    return { erreur: 'Attribuez une matière (ou un sous-thème) à cette source avant de la traiter.' };
  }
  const matiere = await pool.query('SELECT niveau_id FROM matieres WHERE id = $1', [matiereId]);
  if (matiere.rows.length === 0) {
    return { erreur: 'Matière introuvable.' };
  }
  return {
    matiereId,
    niveauId: matiere.rows[0].niveau_id,
    sousThemeId: src.sous_theme_cible_id || null,
  };
}

// Traite une source : extraction du texte, parsing structuré (sans IA),
// repli sur l'IA si le format n'est pas reconnu, puis insertion des
// questions en file de validation.
async function traiterSource(sourceId) {
  const source = await pool.query('SELECT * FROM sources WHERE id = $1', [sourceId]);
  if (source.rows.length === 0) {
    return { ok: false, statut: 404, erreur: 'Source introuvable' };
  }
  const src = source.rows[0];
  if (src.statut_traitement === 'traite') {
    return { ok: false, statut: 409, erreur: 'Cette source a déjà été traitée.' };
  }

  const rattachement = await resoudreRattachement(src);
  if (rattachement.erreur) {
    return { ok: false, statut: 400, erreur: rattachement.erreur };
  }

  const extraction = await extraireTexte(src.chemin_stockage);
  if (!extraction.texte) {
    return { ok: false, statut: 422, erreur: extraction.erreur };
  }

  // 1) Extraction structurée déterministe — sans IA, sans coût.
  let questions = parserQuestions(extraction.texte);
  let modele = 'import-structure';

  // 2) Repli sur l'IA si le format n'est pas reconnu.
  if (questions.length === 0) {
    const extraites = await extraireQuestionsIA(extraction.texte, {
      matiere_id: rattachement.matiereId,
      sous_theme_id: rattachement.sousThemeId,
    });
    if (extraites === null) {
      return {
        ok: false,
        statut: 422,
        erreur: "Aucune question détectée dans ce fichier, et aucun fournisseur IA n'est configuré pour une extraction non structurée.",
      };
    }
    questions = extraites;
    modele = 'ia:anthropic';
  }

  if (questions.length === 0) {
    return { ok: false, statut: 422, erreur: 'Aucune question détectée dans ce fichier.' };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { uniques, doublons } = await filtrerDoublons(client, questions, rattachement.matiereId);
    await enregistrerQuestions(client, uniques, {
      niveauId: rattachement.niveauId,
      matiereId: rattachement.matiereId,
      sousThemeId: rattachement.sousThemeId,
      origine: 'import_ia',
      sourceId,
      modele,
      typeTraitement: 'import',
    });
    await client.query(
      'UPDATE sources SET statut_traitement = $1, nb_questions_extraites = $2 WHERE id = $3',
      ['traite', uniques.length, sourceId]
    );
    await client.query('COMMIT');
    return { ok: true, nb: uniques.length, nb_doublons: doublons.length, modele };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { traiterSource };
