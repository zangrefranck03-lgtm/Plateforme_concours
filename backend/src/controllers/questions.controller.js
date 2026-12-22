const pool = require('../config/db');
const { controlerQuestion } = require('../utils/controle-question');

const CHAMPS_MODIFIABLES = [
  'niveau_id', 'matiere_id', 'sous_theme_id', 'type_question_id', 'difficulte',
  'concours_id', 'session_concours_id', 'enonce', 'choix', 'type_reponse',
  'reponse_correcte', 'explication', 'page_source',
];

// GET /api/questions — liste filtrable et paginée.
// Usage type côté révisions : ?niveau_id=1&matiere_id=3&statut=validee
// Usage type côté admin     : ?statut=en_attente
async function listerQuestions(req, res) {
  try {
    const { niveau_id, matiere_id, sous_theme_id, statut, origine, concours_id } = req.query;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limite = Math.min(parseInt(req.query.limite, 10) || 20, 100);
    const decalage = (page - 1) * limite;

    const conditions = [];
    const params = [];

    const ajouterFiltre = (colonne, valeur) => {
      if (valeur !== undefined) {
        params.push(valeur);
        conditions.push(`${colonne} = $${params.length}`);
      }
    };
    ajouterFiltre('niveau_id', niveau_id);
    ajouterFiltre('matiere_id', matiere_id);
    ajouterFiltre('sous_theme_id', sous_theme_id);
    ajouterFiltre('statut', statut);
    ajouterFiltre('origine', origine);
    ajouterFiltre('concours_id', concours_id);

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    params.push(limite, decalage);
    const sql = `
      SELECT id, niveau_id, matiere_id, sous_theme_id, type_question_id, difficulte,
             concours_id, session_concours_id, enonce, choix, type_reponse,
             reponse_correcte, explication, origine, statut, score_confiance,
             date_creation
      FROM questions
      ${whereSql}
      ORDER BY date_creation DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `;
    const result = await pool.query(sql, params);

    const totalSql = `SELECT COUNT(*) FROM questions ${whereSql}`;
    const totalResult = await pool.query(totalSql, params.slice(0, conditions.length));

    res.json({
      donnees: result.rows,
      pagination: { page, limite, total: parseInt(totalResult.rows[0].count, 10) },
    });
  } catch (err) {
    console.error('Erreur lors de la récupération des questions :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/questions/:id
async function obtenirQuestion(req, res) {
  try {
    const result = await pool.query('SELECT * FROM questions WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Question introuvable' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la récupération de la question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/questions — création manuelle (par un admin). Les questions
// importées/générées par IA passent par un autre flux (import batch),
// pas par cette route.
async function creerQuestion(req, res) {
  try {
    const { niveau_id, matiere_id, type_question_id, enonce, reponse_correcte } = req.body;
    if (!niveau_id || !matiere_id || !type_question_id || !enonce || !reponse_correcte) {
      return res.status(400).json({
        erreur: 'Champs obligatoires manquants : niveau_id, matiere_id, type_question_id, enonce, reponse_correcte',
      });
    }

    const {
      sous_theme_id, difficulte, concours_id, session_concours_id,
      choix, type_reponse, explication, page_source,
    } = req.body;

    const result = await pool.query(
      `INSERT INTO questions
        (niveau_id, matiere_id, sous_theme_id, type_question_id, difficulte,
         concours_id, session_concours_id, enonce, choix, type_reponse,
         reponse_correcte, explication, page_source, origine, statut)
       VALUES ($1,$2,$3,$4,COALESCE($5::difficulte_question,'moyen'),$6,$7,$8,$9,COALESCE($10::type_reponse_question,'unique'),$11,$12,$13,'manuel','en_attente')
       RETURNING *`,
      [niveau_id, matiere_id, sous_theme_id || null, type_question_id, difficulte,
        concours_id || null, session_concours_id || null, enonce, choix || null, type_reponse,
        reponse_correcte, explication || null, page_source || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la création de la question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// PUT /api/questions/:id — édition libre (hors workflow de validation).
// Utile pour corriger une question déjà validée sans repasser par la file.
async function modifierQuestion(req, res) {
  try {
    const { id } = req.params;
    const champsRecus = Object.keys(req.body).filter((c) => CHAMPS_MODIFIABLES.includes(c));

    if (champsRecus.length === 0) {
      return res.status(400).json({ erreur: 'Aucun champ modifiable fourni' });
    }

    const actuelle = await pool.query(
      'SELECT statut, enonce, choix, type_reponse, reponse_correcte FROM questions WHERE id = $1',
      [id]
    );
    if (actuelle.rows[0]?.statut === 'validee') {
      const problemes = controlerQuestion({ ...actuelle.rows[0], ...req.body });
      if (problemes.length) return res.status(400).json({ erreur: problemes.join(' '), problemes });
    }

    const sets = champsRecus.map((champ, i) => `${champ} = $${i + 1}`);
    const valeurs = champsRecus.map((champ) => req.body[champ]);
    valeurs.push(id);

    const result = await pool.query(
      `UPDATE questions SET ${sets.join(', ')}, date_maj = now() WHERE id = $${valeurs.length} RETURNING *`,
      valeurs
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Question introuvable' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la modification de la question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// DELETE /api/questions/:id — suppression restreinte aux questions qui ne
// sont pas encore dans la banque définitive, pour ne jamais effacer par
// erreur l'historique d'un candidat (tentatives_questions en cascade).
async function supprimerQuestion(req, res) {
  try {
    const { id } = req.params;
    const verif = await pool.query('SELECT statut FROM questions WHERE id = $1', [id]);
    if (verif.rows.length === 0) {
      return res.status(404).json({ erreur: 'Question introuvable' });
    }
    if (verif.rows[0].statut === 'validee') {
      return res.status(409).json({
        erreur: 'Impossible de supprimer une question déjà validée. Utilisez plutôt une modification, pour préserver l\'historique des candidats.',
      });
    }
    await pool.query('DELETE FROM questions WHERE id = $1', [id]);
    res.status(204).send();
  } catch (err) {
    console.error('Erreur lors de la suppression de la question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { listerQuestions, obtenirQuestion, creerQuestion, modifierQuestion, supprimerQuestion };
