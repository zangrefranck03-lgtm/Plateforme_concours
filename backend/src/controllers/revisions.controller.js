const pool = require('../config/db');
const { evaluerReponse } = require('../utils/evaluation');
const { verifierEtAttribuerBadges } = require('../utils/badges');

// GET /api/revisions/aujourdhui?niveau_id=&matiere_id=&sous_theme_id=&limite=20
// Renvoie en priorité les questions dues aujourd'hui (progression_utilisateur.
// prochaine_revision_date <= aujourd'hui), puis complète avec des questions
// validées jamais vues, jusqu'à la limite demandée. 100% algorithmique,
// aucun appel IA — conforme au principe directeur du projet.
async function fileDuJour(req, res) {
  try {
    let { niveau_id, matiere_id, sous_theme_id } = req.query;
    const limite = Math.min(parseInt(req.query.limite, 10) || 20, 100);

    if (sous_theme_id && !/^\d+$/.test(sous_theme_id)) {
      return res.status(400).json({ erreur: 'sous_theme_id doit être un identifiant numérique valide' });
    }

    // À défaut de niveau explicite dans la requête, on retombe sur
    // l'objectif concours du candidat (s'il en a défini un) — le
    // parcours se filtre naturellement sans que le candidat ait à choisir.
    if (!niveau_id) {
      const objectif = await pool.query(
        'SELECT niveau_id FROM objectif_utilisateur WHERE utilisateur_id = $1', [req.user.id]
      );
      if (objectif.rows.length > 0) niveau_id = objectif.rows[0].niveau_id;
    }

    const filtresQuestions = [];
    const valeursFiltres = [];
    if (niveau_id) {
      valeursFiltres.push(niveau_id);
      filtresQuestions.push(`q.niveau_id = $${valeursFiltres.length + 1}`);
    }
    if (matiere_id) {
      valeursFiltres.push(matiere_id);
      filtresQuestions.push(`q.matiere_id = $${valeursFiltres.length + 1}`);
    }
    if (sous_theme_id) {
      valeursFiltres.push(sous_theme_id);
      filtresQuestions.push(`q.sous_theme_id = $${valeursFiltres.length + 1}`);
    }
    const filtreQuestions = filtresQuestions.map((filtre) => `AND ${filtre}`).join('\n         ');
    const paramsDues = [req.user.id, ...valeursFiltres];

    const dues = await pool.query(
      `SELECT q.id, q.enonce, q.choix, q.type_reponse, q.difficulte,
              pu.prochaine_revision_date, pu.intervalle_jours
       FROM progression_utilisateur pu
       JOIN questions q ON q.id = pu.question_id
       WHERE pu.utilisateur_id = $1 AND q.statut = 'validee'
         AND pu.prochaine_revision_date <= CURRENT_DATE
         ${filtreQuestions}
       ORDER BY pu.prochaine_revision_date ASC
       LIMIT ${limite}`,
      paramsDues
    );

    let questions = dues.rows;

    if (questions.length < limite) {
      const restant = limite - questions.length;
      const paramsNeuves = [req.user.id, ...valeursFiltres];

      const neuves = await pool.query(
        `SELECT q.id, q.enonce, q.choix, q.type_reponse, q.difficulte, NULL AS prochaine_revision_date, NULL AS intervalle_jours
         FROM questions q
         WHERE q.statut = 'validee' ${filtreQuestions}
           AND NOT EXISTS (
             SELECT 1 FROM progression_utilisateur pu
             WHERE pu.utilisateur_id = $1 AND pu.question_id = q.id
           )
         ORDER BY random()
         LIMIT ${restant}`,
        paramsNeuves
      );
      questions = questions.concat(neuves.rows);
    }

    res.json(questions);
  } catch (err) {
    console.error('Erreur lors de la récupération de la file de révision :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/revisions/repondre  { question_id, reponse_donnee, temps_reponse_secondes }
// Révision libre, hors examen (examen_id = NULL dans tentatives_questions).
// Le trigger PL/pgSQL met à jour progression_utilisateur automatiquement.
async function repondre(req, res) {
  try {
    const { question_id, reponse_donnee, temps_reponse_secondes } = req.body;
    if (!question_id) {
      return res.status(400).json({ erreur: 'Champ obligatoire : question_id' });
    }

    const question = await pool.query(
      'SELECT type_reponse, reponse_correcte, explication FROM questions WHERE id = $1 AND statut = \'validee\'',
      [question_id]
    );
    if (question.rows.length === 0) {
      return res.status(404).json({ erreur: 'Question introuvable ou non validée' });
    }

    const estCorrecte = evaluerReponse(question.rows[0], reponse_donnee);

    await pool.query(
      `INSERT INTO tentatives_questions (utilisateur_id, question_id, examen_id, reponse_donnee, est_correcte, temps_reponse_secondes)
       VALUES ($1, $2, NULL, $3, $4, $5)`,
      [req.user.id, question_id, reponse_donnee, estCorrecte, temps_reponse_secondes || null]
    );

    const nouveauxBadges = await verifierEtAttribuerBadges(req.user.id);

    res.json({
      est_correcte: estCorrecte,
      reponse_correcte: question.rows[0].reponse_correcte,
      explication: question.rows[0].explication,
      nouveaux_badges: nouveauxBadges,
    });
  } catch (err) {
    console.error('Erreur lors de l\'enregistrement de la révision :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/revisions/statistiques — vue d'ensemble de la progression du candidat
async function statistiques(req, res) {
  try {
    const result = await pool.query(
      `SELECT
         COUNT(*) AS nb_questions_vues,
         COUNT(*) FILTER (WHERE prochaine_revision_date <= CURRENT_DATE) AS nb_dues_aujourdhui,
         COALESCE(SUM(nb_reussites), 0) AS total_reussites,
         COALESCE(SUM(nb_echecs), 0) AS total_echecs
       FROM progression_utilisateur WHERE utilisateur_id = $1`,
      [req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la récupération des statistiques :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/revisions/matieres — taux de maîtrise par matière, calculé sur
// les questions déjà rencontrées par le candidat. Alimente le sélecteur
// de matières et les étoiles de progression.
async function statistiquesParMatiere(req, res) {
  try {
    const result = await pool.query(
      `SELECT m.id, m.nom, n.code AS niveau,
              COALESCE(SUM(pu.nb_reussites), 0)::int AS reussites,
              COALESCE(SUM(pu.nb_reussites + pu.nb_echecs), 0)::int AS tentatives
       FROM matieres m
       JOIN niveaux n ON n.id = m.niveau_id
       LEFT JOIN questions q ON q.matiere_id = m.id AND q.statut = 'validee'
       LEFT JOIN progression_utilisateur pu ON pu.question_id = q.id AND pu.utilisateur_id = $1
       GROUP BY m.id, m.nom, n.code, n.ordre, m.ordre
       ORDER BY n.ordre, m.ordre`,
      [req.user.id]
    );
    const donnees = result.rows.map((r) => ({
      ...r,
      taux_reussite: r.tentatives > 0 ? Math.round((r.reussites / r.tentatives) * 100) : null,
    }));
    res.json(donnees);
  } catch (err) {
    console.error('Erreur lors de la récupération des statistiques par matière :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/revisions/points-faibles — les sous-thèmes où le candidat
// réussit le moins, parmi ceux suffisamment pratiqués (≥3 tentatives)
// pour que le taux soit significatif. Alimente "Travailler mes points faibles".
async function pointsFaibles(req, res) {
  try {
    const { niveau_id } = req.query;
    if (niveau_id && !/^\d+$/.test(niveau_id)) {
      return res.status(400).json({ erreur: 'niveau_id doit être un identifiant numérique valide' });
    }

    const params = [req.user.id];
    const filtreNiveau = niveau_id ? 'AND m.niveau_id = $2' : '';
    if (niveau_id) params.push(niveau_id);

    const result = await pool.query(
      `SELECT st.id, st.id AS sous_theme_id, st.nom, m.nom AS matiere, m.id AS matiere_id,
              m.niveau_id,
              SUM(pu.nb_reussites)::int AS reussites,
              SUM(pu.nb_reussites + pu.nb_echecs)::int AS tentatives
       FROM progression_utilisateur pu
       JOIN questions q ON q.id = pu.question_id
       JOIN sous_themes st ON st.id = q.sous_theme_id
       JOIN matieres m ON m.id = st.matiere_id
       WHERE pu.utilisateur_id = $1
         ${filtreNiveau}
       GROUP BY st.id, st.nom, m.nom, m.id, m.niveau_id
       HAVING SUM(pu.nb_reussites + pu.nb_echecs) >= 3
       ORDER BY (SUM(pu.nb_reussites)::float / NULLIF(SUM(pu.nb_reussites + pu.nb_echecs), 0)) ASC
       LIMIT 5`,
      params
    );
    const donnees = result.rows.map((r) => ({
      ...r,
      taux_reussite: Math.round((r.reussites / r.tentatives) * 100),
    }));
    res.json(donnees);
  } catch (err) {
    console.error('Erreur lors de la récupération des points faibles :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { fileDuJour, repondre, statistiques, statistiquesParMatiere, pointsFaibles };
