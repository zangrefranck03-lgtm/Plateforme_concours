const pool = require('../config/db');

const DUREES_JOURS = { mensuel: 30, trimestriel: 90, annuel: 365 };

// GET /api/abonnements/moi — statut d'abonnement du candidat connecté
async function monAbonnement(req, res) {
  try {
    const result = await pool.query(
      `SELECT * FROM abonnements
       WHERE utilisateur_id = $1
       ORDER BY (statut = 'actif' AND date_fin >= CURRENT_DATE) DESC NULLS LAST, date_creation DESC LIMIT 1`,
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.json({ abonnement: null, actif: false });
    }
    const abonnement = result.rows[0];
    const actif = abonnement.statut === 'actif' && new Date(abonnement.date_fin) >= new Date();
    res.json({ abonnement, actif });
  } catch (err) {
    console.error('Erreur lors de la récupération de l\'abonnement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/abonnements — crée un abonnement en attente de paiement.
// Il ne devient 'actif' qu'une fois le paiement confirmé (voir
// paiements.controller.js / POST .../confirmer).
async function creerAbonnement(req, res) {
  try {
    const { formule } = req.body;
    if (!formule || !DUREES_JOURS[formule]) {
      return res.status(400).json({ erreur: `formule invalide, attendu : ${Object.keys(DUREES_JOURS).join(', ')}` });
    }

    const montants = { mensuel: 2000, trimestriel: 5000, annuel: 18000 }; // FCFA, valeurs indicatives à ajuster
    const dureeJours = DUREES_JOURS[formule];

    const result = await pool.query(
      `INSERT INTO abonnements (utilisateur_id, formule, montant, date_debut, date_fin, statut)
       VALUES ($1, $2, $3, CURRENT_DATE, CURRENT_DATE + $4 * INTERVAL '1 day', 'expire')
       RETURNING *`,
      // statut 'expire' tant qu'aucun paiement n'est confirmé — passe à
      // 'actif' uniquement via la confirmation de paiement.
      [req.user.id, formule, montants[formule], dureeJours]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la création de l\'abonnement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/abonnements — vue admin, tous les abonnements
async function listerTousAbonnements(req, res) {
  try {
    const { statut } = req.query;
    const params = [];
    let sql = `SELECT a.*, u.nom_complet, u.email FROM abonnements a JOIN utilisateurs u ON u.id = a.utilisateur_id`;
    if (statut) {
      params.push(statut);
      sql += ` WHERE a.statut = $1`;
    }
    sql += ' ORDER BY a.date_creation DESC';
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des abonnements :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { monAbonnement, creerAbonnement, listerTousAbonnements };
