const pool = require('../config/db');
const { extraireTexte } = require('../services/extraction.service');
const { genererQuestionsIA } = require('../services/ia.service');
const { enregistrerQuestions } = require('../services/questions.service');
const { filtrerDoublons } = require('../services/doublons.service');

// GET /api/generation/lacunes — sous-thèmes classés par couverture
// croissante (les moins couverts en premier), pour cibler la génération.
async function lacunes(req, res) {
  try {
    const result = await pool.query(
      `SELECT st.id, st.nom, m.id AS matiere_id, m.nom AS matiere, n.id AS niveau_id, n.code AS niveau,
              COUNT(q.id) FILTER (WHERE q.statut = 'validee')::int AS nb_validees,
              COUNT(q.id)::int AS nb_questions
       FROM sous_themes st
       JOIN matieres m ON m.id = st.matiere_id
       JOIN niveaux n ON n.id = m.niveau_id
       LEFT JOIN questions q ON q.sous_theme_id = st.id
       GROUP BY st.id, st.nom, m.id, m.nom, n.id, n.code, n.ordre, m.ordre, st.ordre
       ORDER BY nb_validees ASC, n.ordre, m.ordre, st.ordre
       LIMIT 30`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors du calcul des lacunes :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/generation  { sous_theme_id, source_id?, nombre? }
// Génère des questions ancrées sur une source (ou le programme du
// sous-thème) et les place en file de validation.
async function generer(req, res) {
  try {
    const { sous_theme_id, source_id } = req.body;
    const nombre = Math.min(parseInt(req.body.nombre, 10) || 5, 20);
    if (!sous_theme_id) {
      return res.status(400).json({ erreur: 'Champ obligatoire : sous_theme_id' });
    }

    const sousTheme = await pool.query(
      `SELECT st.nom, st.matiere_id, m.niveau_id
       FROM sous_themes st JOIN matieres m ON m.id = st.matiere_id
       WHERE st.id = $1`,
      [sous_theme_id]
    );
    if (sousTheme.rows.length === 0) {
      return res.status(404).json({ erreur: 'Sous-thème introuvable' });
    }

    let texteSource = null;
    if (source_id) {
      const source = await pool.query('SELECT * FROM sources WHERE id = $1', [source_id]);
      if (source.rows.length === 0) {
        return res.status(404).json({ erreur: 'Source introuvable' });
      }
      const extraction = await extraireTexte(source.rows[0].chemin_stockage);
      texteSource = extraction.texte || null;
    }

    const questions = await genererQuestionsIA(
      {
        sous_theme: sousTheme.rows[0].nom,
        matiere_id: sousTheme.rows[0].matiere_id,
        niveau_id: sousTheme.rows[0].niveau_id,
        nombre,
      },
      texteSource,
      nombre
    );

    if (questions === null) {
      return res.status(501).json({
        erreur: 'Aucun fournisseur IA configuré. Définissez IA_PROVIDER=anthropic et ANTHROPIC_API_KEY dans backend/.env.',
      });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { uniques, doublons } = await filtrerDoublons(client, questions, sousTheme.rows[0].matiere_id);
      await enregistrerQuestions(client, uniques, {
        niveauId: sousTheme.rows[0].niveau_id,
        matiereId: sousTheme.rows[0].matiere_id,
        sousThemeId: Number(sous_theme_id),
        origine: 'generation_ia',
        sourceId: source_id || null,
        modele: 'ia:anthropic',
        typeTraitement: 'generation',
      });
      await client.query('COMMIT');
      res.status(201).json({
        nb: uniques.length,
        nb_doublons: doublons.length,
        message: `${uniques.length} question(s) générée(s), ${doublons.length} doublon(s) ignoré(s), en attente de validation`,
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Erreur lors de la génération de questions :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

async function genererConcours(req, res) {
  return res.status(501).json({
    erreur: 'La génération ciblée par concours sera disponible après configuration des sections et de leurs matières.',
  });
}

module.exports = { lacunes, generer, genererConcours };
