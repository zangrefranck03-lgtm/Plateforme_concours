const pool = require('../config/db');

// GET /api/concours?niveau_id=&actif=true — public, consulté par les
// candidats pour choisir leur préparation ciblée.
async function listerConcours(req, res) {
  try {
    const { niveau_id, actif } = req.query;
    const conditions = [];
    const params = [];

    if (niveau_id) {
      params.push(niveau_id);
      conditions.push(`niveau_id = $${params.length}`);
    }
    if (actif !== undefined) {
      params.push(actif === 'true');
      conditions.push(`actif = $${params.length}`);
    }
    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT c.id, c.nom, c.organisme, c.niveau_id, c.description, c.actif, c.date_creation,
              COALESCE(
                json_agg(json_build_object(
                  'id', s.id, 'nom', s.nom, 'matiere_id', s.matiere_id,
                  'nombre_questions', s.nombre_questions, 'ordre', s.ordre
                ) ORDER BY s.ordre) FILTER (WHERE s.id IS NOT NULL), '[]'
              ) AS sections
       FROM concours c
       LEFT JOIN sections_concours s ON s.concours_id = c.id
       ${whereSql}
       GROUP BY c.id
       ORDER BY c.nom`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des concours :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/concours/:id/sessions
async function listerSessions(req, res) {
  try {
    const result = await pool.query(
      'SELECT id, concours_id, annee, date_session FROM sessions_concours WHERE concours_id = $1 ORDER BY annee DESC',
      [req.params.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des sessions :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/concours — admin uniquement
async function creerConcours(req, res) {
  try {
    const { nom, organisme, niveau_id, description } = req.body;
    if (!nom) {
      return res.status(400).json({ erreur: 'Champ obligatoire : nom' });
    }
    const result = await pool.query(
      `INSERT INTO concours (nom, organisme, niveau_id, description)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [nom, organisme || null, niveau_id || null, description || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la création du concours :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/concours/:id/sessions — admin uniquement
async function creerSession(req, res) {
  try {
    const { id } = req.params;
    const { annee, date_session } = req.body;
    if (!annee) {
      return res.status(400).json({ erreur: 'Champ obligatoire : annee' });
    }
    const result = await pool.query(
      `INSERT INTO sessions_concours (concours_id, annee, date_session)
       VALUES ($1, $2, $3) RETURNING *`,
      [id, annee, date_session || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erreur: 'Une session existe déjà pour cette année et ce concours' });
    }
    console.error('Erreur lors de la création de la session :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { listerConcours, listerSessions, creerConcours, creerSession };
