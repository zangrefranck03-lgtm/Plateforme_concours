const pool = require('../config/db');

// GET /api/matieres?niveau_id=1 — liste les matières, filtrable par niveau
async function listerMatieres(req, res) {
  try {
    const { niveau_id } = req.query;
    const params = [];
    let sql = 'SELECT id, niveau_id, nom, ordre FROM matieres';
    if (niveau_id) {
      params.push(niveau_id);
      sql += ' WHERE niveau_id = $1';
    }
    sql += ' ORDER BY ordre';
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des matières :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/matieres/:id/sous-themes — sous-thèmes d'une matière donnée
// (invisibles pour le candidat côté interface, utilisés en interne par
// le moteur de classification et de génération IA)
async function listerSousThemes(req, res) {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT id, matiere_id, nom, ordre FROM sous_themes WHERE matiere_id = $1 ORDER BY ordre',
      [id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des sous-thèmes :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { listerMatieres, listerSousThemes };
