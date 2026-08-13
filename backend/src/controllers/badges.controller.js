const pool = require('../config/db');

// GET /api/badges — catalogue complet (public pour un utilisateur connecté)
async function catalogue(req, res) {
  try {
    const result = await pool.query('SELECT id, code, nom, description, icone FROM badges ORDER BY id');
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération du catalogue de badges :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/badges/moi — badges obtenus par le candidat connecté,
// avec le nom de la matière le cas échéant (badge "Expert").
async function mesBadges(req, res) {
  try {
    const result = await pool.query(
      `SELECT b.code, b.nom, b.description, b.icone, ub.date_obtention, m.nom AS matiere
       FROM utilisateur_badges ub
       JOIN badges b ON b.id = ub.badge_id
       LEFT JOIN matieres m ON m.id = ub.matiere_id
       WHERE ub.utilisateur_id = $1
       ORDER BY ub.date_obtention DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des badges :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { catalogue, mesBadges };
