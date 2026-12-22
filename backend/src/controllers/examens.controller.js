const pool = require('../config/db');
const { evaluerReponse } = require('../utils/evaluation');
const { verifierEtAttribuerBadges } = require('../utils/badges');

const NB_QUESTIONS_EXAMEN = 50;
const DUREE_EXAMEN_SECONDES = 60 * 60;

// POST /api/examens  { niveau_id, matiere_id?, concours_id? }
// Sélectionne aléatoirement des questions validées correspondant aux
// critères, crée l'examen et ses lignes examen_questions, puis renvoie
// les questions SANS la réponse correcte (elle serait sinon visible dans
// le réseau avant même que le candidat ait répondu).
async function demarrerExamen(req, res) {
  let client;
  let transactionActive = false;
  try {
    client = await pool.connect();
    const { niveau_id, matiere_id, concours_id } = req.body;

    if (!niveau_id) {
      return res.status(400).json({ erreur: 'Champ obligatoire : niveau_id' });
    }

    const conditions = [`statut = 'validee'`, `niveau_id = $1`];
    const params = [niveau_id];
    if (matiere_id) {
      params.push(matiere_id);
      conditions.push(`matiere_id = $${params.length}`);
    }
    if (concours_id) {
      params.push(concours_id);
      conditions.push(`concours_id = $${params.length}`);
    }
    params.push(NB_QUESTIONS_EXAMEN);

    await client.query('BEGIN');
    transactionActive = true;

    const questions = await client.query(
      `SELECT id, enonce, choix, type_question_id, difficulte, type_reponse
       FROM questions
       WHERE ${conditions.join(' AND ')}
       ORDER BY random()
       LIMIT $${params.length}`,
      params
    );

    if (questions.rows.length < NB_QUESTIONS_EXAMEN) {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(422).json({
        erreur: `Un examen nécessite ${NB_QUESTIONS_EXAMEN} questions validées; ${questions.rows.length} seulement correspondent à ces critères.`,
      });
    }

    const examen = await client.query(
      `INSERT INTO examens_blancs (utilisateur_id, niveau_id, matiere_id, duree_secondes, bareme, statut)
       VALUES ($1, $2, $3, $4, 50, 'en_cours') RETURNING *`,
      [req.user.id, niveau_id, matiere_id || null, DUREE_EXAMEN_SECONDES]
    );

    let ordre = 1;
    for (const q of questions.rows) {
      await client.query(
        `INSERT INTO examen_questions (examen_id, question_id, ordre) VALUES ($1, $2, $3)`,
        [examen.rows[0].id, q.id, ordre]
      );
      ordre += 1;
    }

    await client.query('COMMIT');
    transactionActive = false;

    res.status(201).json({
      examen: examen.rows[0],
      // reponse_correcte volontairement absente ici
      questions: questions.rows.map((q) => ({
        id: q.id, ordre: questions.rows.indexOf(q) + 1, enonce: q.enonce,
        choix: q.choix, type_reponse: q.type_reponse, difficulte: q.difficulte,
      })),
    });
  } catch (err) {
    if (client && transactionActive) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Erreur lors du démarrage de l\'examen :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    if (client) client.release();
  }
}

async function verifierProprietaire(examenId, utilisateurId) {
  const result = await pool.query('SELECT * FROM examens_blancs WHERE id = $1', [examenId]);
  if (result.rows.length === 0) return { existe: false };
  return { existe: true, examen: result.rows[0], estProprietaire: result.rows[0].utilisateur_id === utilisateurId };
}

async function verifierProprietaireVerrouille(client, examenId, utilisateurId) {
  const result = await client.query('SELECT * FROM examens_blancs WHERE id = $1 FOR UPDATE', [examenId]);
  if (result.rows.length === 0) return { existe: false };
  return { existe: true, examen: result.rows[0], estProprietaire: result.rows[0].utilisateur_id === utilisateurId };
}

// POST /api/examens/:id/reponses  { question_id, reponse_donnee, temps_reponse_secondes }
async function repondre(req, res) {
  try {
    const { id } = req.params;
    const { question_id, reponse_donnee, temps_reponse_secondes } = req.body;
    if (!question_id) {
      return res.status(400).json({ erreur: 'Champ obligatoire : question_id' });
    }
    if (reponse_donnee !== null && typeof reponse_donnee !== 'string') {
      return res.status(400).json({ erreur: 'reponse_donnee doit être une chaîne ou null.' });
    }

    const check = await verifierProprietaire(id, req.user.id);
    if (!check.existe) return res.status(404).json({ erreur: 'Examen introuvable' });
    if (!check.estProprietaire) return res.status(403).json({ erreur: 'Cet examen ne vous appartient pas' });
    if (check.examen.statut !== 'en_cours') {
      return res.status(409).json({ erreur: 'Cet examen est déjà terminé' });
    }
    const dureeMaximale = Number(check.examen.duree_secondes);
    const dateDebut = new Date(check.examen.date_debut).getTime();
    if (dureeMaximale > 0 && Date.now() >= dateDebut + dureeMaximale * 1000) {
      return res.status(409).json({ erreur: 'Le temps est écoulé; les réponses ne sont plus acceptées.' });
    }

    const reponse = typeof reponse_donnee === 'string' ? reponse_donnee.trim() : '';
    const dansExamen = await pool.query(
      'SELECT 1 FROM examen_questions WHERE examen_id = $1 AND question_id = $2',
      [id, question_id]
    );
    if (dansExamen.rows.length === 0) {
      return res.status(404).json({ erreur: 'Cette question ne fait pas partie de cet examen' });
    }

    if (!reponse) {
      await pool.query(
        `UPDATE examen_questions
         SET reponse_utilisateur = NULL, est_correcte = NULL, temps_reponse_secondes = NULL
         WHERE examen_id = $1 AND question_id = $2`,
        [id, question_id]
      );
      return res.json({ est_correcte: null });
    }

    const question = await pool.query(
      'SELECT type_reponse, reponse_correcte FROM questions WHERE id = $1', [question_id]
    );
    if (question.rows.length === 0) return res.status(404).json({ erreur: 'Question introuvable' });

    const estCorrecte = evaluerReponse(question.rows[0], reponse);

    await pool.query(
      `UPDATE examen_questions
       SET reponse_utilisateur = $1, est_correcte = $2, temps_reponse_secondes = $3
       WHERE examen_id = $4 AND question_id = $5`,
      [reponse, estCorrecte, temps_reponse_secondes || null, id, question_id]
    );

    res.json({ est_correcte: estCorrecte });
  } catch (err) {
    console.error('Erreur lors de l\'enregistrement de la réponse :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/examens/:id/terminer — calcule la note et enregistre chaque
// réponse dans tentatives_questions (alimente la répétition espacée).
async function terminerExamen(req, res) {
  let client;
  let transactionActive = false;
  try {
    client = await pool.connect();
    const { id } = req.params;
    await client.query('BEGIN');
    transactionActive = true;

    const check = await verifierProprietaireVerrouille(client, id, req.user.id);
    if (!check.existe) {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(404).json({ erreur: 'Examen introuvable' });
    }
    if (!check.estProprietaire) {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(403).json({ erreur: 'Cet examen ne vous appartient pas' });
    }
    if (check.examen.statut !== 'en_cours') {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(409).json({ erreur: 'Cet examen est déjà terminé' });
    }

    const reponses = await client.query(
      'SELECT question_id, reponse_utilisateur, est_correcte, temps_reponse_secondes FROM examen_questions WHERE examen_id = $1',
      [id]
    );

    let nbBonnes = 0, nbMauvaises = 0, nbNonReponses = 0;
    for (const r of reponses.rows) {
      if (r.reponse_utilisateur === null) {
        nbNonReponses += 1;
      } else if (r.est_correcte) {
        nbBonnes += 1;
      } else {
        nbMauvaises += 1;
      }
      // Historise chaque réponse dans tentatives_questions — le trigger
      // met à jour progression_utilisateur automatiquement (répétition
      // espacée), y compris pour les questions rencontrées en examen.
      if (r.reponse_utilisateur !== null) {
        await client.query(
          `INSERT INTO tentatives_questions (utilisateur_id, question_id, examen_id, reponse_donnee, est_correcte, temps_reponse_secondes)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [req.user.id, r.question_id, id, r.reponse_utilisateur, r.est_correcte, r.temps_reponse_secondes]
        );
      }
    }

    const total = reponses.rows.length;
    const bareme = parseFloat(check.examen.bareme);
    const note = total > 0 ? Math.round((nbBonnes / total) * bareme * 100) / 100 : 0;

    const examen = await client.query(
      `UPDATE examens_blancs
       SET statut = 'termine', date_fin = now(),
           duree_secondes = CASE
             WHEN duree_secondes > 0 THEN LEAST(duree_secondes, EXTRACT(EPOCH FROM (now() - date_debut))::INTEGER)
             ELSE EXTRACT(EPOCH FROM (now() - date_debut))::INTEGER
           END,
           note = $1, nb_bonnes_reponses = $2, nb_mauvaises_reponses = $3, nb_non_reponses = $4
       WHERE id = $5 RETURNING *`,
      [note, nbBonnes, nbMauvaises, nbNonReponses, id]
    );

    await client.query('COMMIT');
    transactionActive = false;

    let nouveauxBadges = [];
    try {
      nouveauxBadges = await verifierEtAttribuerBadges(req.user.id);
    } catch (badgeError) {
      console.error('Erreur lors de l\'attribution des badges :', badgeError);
    }

    res.json({ ...examen.rows[0], nouveaux_badges: nouveauxBadges });
  } catch (err) {
    if (client && transactionActive) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Erreur lors de la finalisation de l\'examen :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    if (client) client.release();
  }
}

// GET /api/examens/:id — détail + correction complète (uniquement une
// fois l'examen terminé, et uniquement pour son propriétaire ou un admin)
async function obtenirExamen(req, res) {
  try {
    const { id } = req.params;
    const check = await verifierProprietaire(id, req.user.id);
    if (!check.existe) return res.status(404).json({ erreur: 'Examen introuvable' });
    if (!check.estProprietaire && req.user.role !== 'admin') {
      return res.status(403).json({ erreur: 'Cet examen ne vous appartient pas' });
    }

    const detailSql = check.examen.statut === 'termine'
      ? `SELECT eq.ordre, eq.reponse_utilisateur, eq.est_correcte, eq.temps_reponse_secondes,
                eq.question_id AS id, q.enonce, q.choix, q.reponse_correcte, q.explication
         FROM examen_questions eq JOIN questions q ON q.id = eq.question_id
         WHERE eq.examen_id = $1 ORDER BY eq.ordre`
      : `SELECT eq.ordre, eq.question_id AS id, eq.reponse_utilisateur,
                q.enonce, q.choix, q.type_reponse
         FROM examen_questions eq JOIN questions q ON q.id = eq.question_id
         WHERE eq.examen_id = $1 ORDER BY eq.ordre`;

    const details = await pool.query(detailSql, [id]);
    res.json({ examen: check.examen, questions: details.rows });
  } catch (err) {
    console.error('Erreur lors de la récupération de l\'examen :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/examens/moi — historique des examens du candidat connecté
async function mesExamens(req, res) {
  try {
    const result = await pool.query(
      `SELECT e.id, e.niveau_id, e.matiere_id, e.statut, e.note, e.bareme,
              e.nb_bonnes_reponses, e.nb_mauvaises_reponses, e.nb_non_reponses,
              e.date_debut, e.date_fin,
              n.nom AS niveau_nom, m.nom AS matiere_nom
       FROM examens_blancs e
       LEFT JOIN niveaux n ON n.id = e.niveau_id
       LEFT JOIN matieres m ON m.id = e.matiere_id
       WHERE e.utilisateur_id = $1 ORDER BY e.date_debut DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des examens :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { demarrerExamen, repondre, terminerExamen, obtenirExamen, mesExamens };
