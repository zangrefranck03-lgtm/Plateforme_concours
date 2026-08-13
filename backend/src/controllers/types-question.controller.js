const pool = require('../config/db');

// GET /api/types-question — référentiel simple, public (utile pour
// construire les formulaires de création côté admin et les filtres).
async function listerTypesQuestion(req, res) {
  try {
    const result = await pool.query('SELECT id, code, nom FROM types_question ORDER BY id');
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des types de question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { listerTypesQuestion };
