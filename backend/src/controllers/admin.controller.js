const pool = require('../config/db');

// GET /api/admin/stats — indicateurs clés du tableau de bord administrateur
// (section 16 du cahier des charges) : candidats, abonnements actifs,
// revenus, volume de questions par statut, examens terminés.
async function statistiques(req, res) {
  try {
    const [utilisateurs, abonnements, revenus, questions, examens] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total FROM utilisateurs WHERE role = 'candidat'"),
      pool.query("SELECT COUNT(*)::int AS actifs FROM abonnements WHERE statut = 'actif' AND date_fin >= CURRENT_DATE"),
      pool.query("SELECT COALESCE(SUM(montant), 0)::numeric AS total FROM paiements WHERE statut = 'reussi'"),
      pool.query('SELECT statut, COUNT(*)::int AS nb FROM questions GROUP BY statut'),
      pool.query("SELECT COUNT(*)::int AS termines FROM examens_blancs WHERE statut = 'termine'"),
    ]);

    const parStatut = Object.fromEntries(questions.rows.map((r) => [r.statut, r.nb]));

    res.json({
      nb_candidats: utilisateurs.rows[0].total,
      abonnements_actifs: abonnements.rows[0].actifs,
      revenus_fcfa: revenus.rows[0].total,
      questions: {
        validees: parStatut.validee || 0,
        en_attente: (parStatut.en_attente || 0) + (parStatut.modifiee || 0),
        rejetees: parStatut.rejetee || 0,
      },
      examens_termines: examens.rows[0].termines,
    });
  } catch (err) {
    console.error('Erreur lors de la récupération des statistiques :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { statistiques };
