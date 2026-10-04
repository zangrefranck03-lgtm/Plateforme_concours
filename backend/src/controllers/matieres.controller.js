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

// GET /api/matieres/sous-themes — tous les sous-thèmes avec leur matière
// et leur niveau, pour la sélection multi-thèmes en génération IA.
async function listerTousSousThemes(req, res) {
  try {
    const result = await pool.query(
      `SELECT st.id, st.nom, st.matiere_id, m.nom AS matiere, m.niveau_id, n.code AS niveau
       FROM sous_themes st
       JOIN matieres m ON m.id = st.matiere_id
       JOIN niveaux n ON n.id = m.niveau_id
       ORDER BY n.ordre, m.ordre, st.ordre`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des sous-thèmes :', err);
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

// POST /api/matieres — création d'une matière pour un niveau (admin)
async function creerMatiere(req, res) {
  try {
    const { niveau_id, nom, ordre } = req.body;
    if (!niveau_id || !nom) {
      return res.status(400).json({ erreur: 'Champs obligatoires : niveau_id, nom' });
    }
    const result = await pool.query(
      `INSERT INTO matieres (niveau_id, nom, ordre) VALUES ($1, $2, COALESCE($3, 0)) RETURNING *`,
      [niveau_id, nom, ordre]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erreur: 'Cette matière existe déjà pour ce niveau' });
    }
    console.error('Erreur lors de la création de la matière :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/matieres/:id/sous-themes — création d'un sous-thème (admin)
async function creerSousTheme(req, res) {
  try {
    const { id } = req.params;
    const { nom, ordre } = req.body;
    if (!nom) {
      return res.status(400).json({ erreur: 'Champ obligatoire : nom' });
    }
    const result = await pool.query(
      `INSERT INTO sous_themes (matiere_id, nom, ordre) VALUES ($1, $2, COALESCE($3, 0)) RETURNING *`,
      [id, nom, ordre]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ erreur: 'Ce sous-thème existe déjà pour cette matière' });
    }
    console.error('Erreur lors de la création du sous-thème :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { listerMatieres, listerTousSousThemes, listerSousThemes, creerMatiere, creerSousTheme };
