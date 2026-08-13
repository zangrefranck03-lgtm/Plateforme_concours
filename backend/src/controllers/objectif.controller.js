const pool = require('../config/db');

// GET /api/objectif/moi
async function monObjectif(req, res) {
  try {
    const result = await pool.query(
      `SELECT o.niveau_id, o.date_examen, n.nom AS niveau_nom, n.code AS niveau_code
       FROM objectif_utilisateur o JOIN niveaux n ON n.id = o.niveau_id
       WHERE o.utilisateur_id = $1`,
      [req.user.id]
    );
    if (result.rows.length === 0) return res.json(null);

    const objectif = result.rows[0];
    if (objectif.date_examen) {
      const jours = Math.ceil((new Date(objectif.date_examen) - new Date()) / 86400000);
      objectif.jours_restants = jours;
    }
    res.json(objectif);
  } catch (err) {
    console.error('Erreur lors de la récupération de l\'objectif :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// PUT /api/objectif  { niveau_id, date_examen? }
async function definirObjectif(req, res) {
  try {
    const { niveau_id, date_examen } = req.body;
    if (!niveau_id) {
      return res.status(400).json({ erreur: 'Champ obligatoire : niveau_id' });
    }
    const result = await pool.query(
      `INSERT INTO objectif_utilisateur (utilisateur_id, niveau_id, date_examen)
       VALUES ($1, $2, $3)
       ON CONFLICT (utilisateur_id) DO UPDATE
       SET niveau_id = $2, date_examen = $3, date_maj = now()
       RETURNING *`,
      [req.user.id, niveau_id, date_examen || null]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la définition de l\'objectif :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { monObjectif, definirObjectif };
