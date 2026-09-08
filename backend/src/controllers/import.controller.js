const pool = require('../config/db');
const { traiterSource } = require('../services/import.service');
const travaux = require('../services/traitements.service');

// POST /api/sources/:id/traiter — déclenche le traitement en arrière-plan.
// La réponse 202 est immédiate ; l'avancement se suit via GET /:id/statut.
async function traiter(req, res) {
  try {
    const { id } = req.params;

    const source = await pool.query('SELECT statut_traitement FROM sources WHERE id = $1', [id]);
    if (source.rows.length === 0) {
      return res.status(404).json({ erreur: 'Source introuvable' });
    }
    const statutActuel = source.rows[0].statut_traitement;

    // Bloque uniquement si une tâche est réellement active en mémoire
    // (permet de relancer une source restée 'en_cours' après redémarrage).
    if (statutActuel === 'en_cours' && travaux.statut(id)) {
      return res.status(409).json({ erreur: 'Traitement déjà en cours' });
    }
    if (statutActuel === 'traite') {
      return res.status(409).json({ erreur: 'Cette source a déjà été traitée.' });
    }

    await pool.query("UPDATE sources SET statut_traitement = 'en_cours' WHERE id = $1", [id]);
    travaux.demarrer(id);

    (async () => {
      const resultat = await traiterSource(id, (etape, message) => travaux.mettreAJour(id, etape, message));
      if (resultat.ok) {
        travaux.terminer(id, { statut: 'traite', nbQuestions: resultat.nb, nbDoublons: resultat.nb_doublons });
      } else {
        travaux.terminer(id, { statut: 'echec', erreur: resultat.erreur });
      }
    })().catch((err) => {
      console.error('Erreur lors du traitement de la source :', err);
      travaux.terminer(id, { statut: 'echec', erreur: 'Erreur serveur' });
    });

    return res.status(202).json({ message: 'Traitement lancé', source_id: id });
  } catch (err) {
    console.error('Erreur lors du lancement du traitement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/sources/:id/statut — avancement du traitement d'une source.
async function statutSource(req, res) {
  try {
    const { id } = req.params;
    const source = await pool.query(
      'SELECT statut_traitement, nb_questions_extraites FROM sources WHERE id = $1',
      [id]
    );
    if (source.rows.length === 0) {
      return res.status(404).json({ erreur: 'Source introuvable' });
    }
    const progression = travaux.statut(id);
    res.json({
      statut: source.rows[0].statut_traitement,
      nb_questions: source.rows[0].nb_questions_extraites,
      etape: progression?.etape || null,
      message: progression?.message || null,
    });
  } catch (err) {
    console.error('Erreur lors de la lecture du statut :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { traiter, statutSource };
