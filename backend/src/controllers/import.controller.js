const { traiterSource } = require('../services/import.service');

// POST /api/sources/:id/traiter — déclenche le traitement d'une source :
// extraction, parsing et mise en file de validation des questions.
async function traiter(req, res) {
  try {
    const resultat = await traiterSource(req.params.id);
    if (!resultat.ok) {
      return res.status(resultat.statut).json({ erreur: resultat.erreur });
    }
    res.json({
      message: `${resultat.nb} question(s) extraite(s), ${resultat.nb_doublons} doublon(s) ignoré(s) — envoyée(s) en file de validation`,
      nb_questions: resultat.nb,
      nb_doublons: resultat.nb_doublons,
      modele: resultat.modele,
    });
  } catch (err) {
    console.error('Erreur lors du traitement de la source :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { traiter };
