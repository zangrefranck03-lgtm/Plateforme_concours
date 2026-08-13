const pool = require('../config/db');

const XP_PAR_NIVEAU = 100; // 100 XP = 1 niveau, simple et lisible, affinable plus tard

// GET /api/gamification/moi
async function monProfil(req, res) {
  try {
    const result = await pool.query(
      'SELECT xp_total, serie_jours_consecutifs, date_derniere_activite FROM gamification_utilisateur WHERE utilisateur_id = $1',
      [req.user.id]
    );
    const donnees = result.rows[0] || { xp_total: 0, serie_jours_consecutifs: 0, date_derniere_activite: null };

    const niveau = Math.floor(donnees.xp_total / XP_PAR_NIVEAU) + 1;
    const xpDansNiveau = donnees.xp_total % XP_PAR_NIVEAU;

    // node-pg renvoie les colonnes DATE sous forme d'objet Date JS — on
    // les reformate en "YYYY-MM-DD" pour comparer avec des dates locales.
    const versDateISO = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
    const aujourdhui = versDateISO(new Date());
    const hier = versDateISO(new Date(Date.now() - 86400000));
    const derniereActivite = versDateISO(donnees.date_derniere_activite);
    const serieActive = derniereActivite === aujourdhui || derniereActivite === hier;

    res.json({
      xp_total: donnees.xp_total,
      niveau,
      xp_dans_niveau: xpDansNiveau,
      xp_pour_niveau_suivant: XP_PAR_NIVEAU,
      serie_jours_consecutifs: serieActive ? donnees.serie_jours_consecutifs : 0,
      actif_aujourdhui: derniereActivite === aujourdhui,
    });
  } catch (err) {
    console.error('Erreur lors de la récupération du profil gamification :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { monProfil };
