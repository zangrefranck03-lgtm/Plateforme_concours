const pool = require('../config/db');

// GET /api/niveaux — retourne les niveaux (BEPC, BAC, Licence) déjà insérés
// par schema.sql. Sert de test de bout en bout : si cette route répond,
// la connexion Express -> PostgreSQL fonctionne.
async function listerNiveaux(req, res) {
  try {
    const result = await pool.query('SELECT id, code, nom, ordre FROM niveaux ORDER BY ordre');
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des niveaux :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { listerNiveaux };
