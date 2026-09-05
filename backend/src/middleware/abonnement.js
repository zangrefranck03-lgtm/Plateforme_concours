const pool = require('../config/db');

// Bloque les routes de contenu payant (révisions, examens blancs) quand
// l'utilisateur n'a pas d'abonnement actif — section 15 du cahier des
// charges : « l'accès est automatiquement bloqué à l'expiration ».
async function abonnementActifRequis(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT id FROM abonnements
       WHERE utilisateur_id = $1 AND statut = 'actif' AND date_fin >= CURRENT_DATE
       ORDER BY date_fin DESC
       LIMIT 1`,
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(403).json({
        erreur: 'Abonnement requis. Souscrivez pour accéder à ce contenu.',
      });
    }
    next();
  } catch (err) {
    console.error('Erreur lors de la vérification de l\'abonnement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { abonnementActifRequis };
