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

    if (statutActuel === 'traite') {
      return res.status(409).json({ erreur: 'Cette source a déjà été traitée.' });
    }

    const delaiVerrouConfigure = Number(process.env.IMPORT_LOCK_TIMEOUT_MINUTES || 30);
    const delaiVerrou = Number.isFinite(delaiVerrouConfigure) && delaiVerrouConfigure > 0
      ? delaiVerrouConfigure
      : 30;
    const prise = await pool.query(
      `UPDATE sources SET statut_traitement = 'en_cours', pages_traitees = 0,
       progression_pct = 0, estimation_secondes = NULL,
       etape_traitement = 'preparation', message_traitement = 'Traitement lancé',
       traitement_demarre_le = now(), traitement_maj_le = now()
       WHERE id = $1
         AND (statut_traitement <> 'en_cours'
              OR COALESCE(traitement_maj_le, traitement_demarre_le) IS NULL
              OR COALESCE(traitement_maj_le, traitement_demarre_le) < now() - ($2 * INTERVAL '1 minute'))
       RETURNING id`,
      [id, delaiVerrou]
    );
    if (prise.rows.length === 0) {
      return res.status(409).json({ erreur: 'Ce fichier est déjà en cours de traitement.' });
    }
    travaux.demarrer(id);

    (async () => {
      const resultat = await traiterSource(id, (etape, message, details) => {
        travaux.mettreAJour(id, etape, message, details);
      });
      if (resultat.ok) {
        travaux.terminer(id, { statut: 'traite', nbQuestions: resultat.nb, nbDoublons: resultat.nb_doublons });
      } else {
        travaux.terminer(id, { statut: 'echec', erreur: resultat.erreur });
      }
    })().catch(async (err) => {
      console.error('Erreur lors du traitement de la source :', err);
      await pool.query(
        `UPDATE sources SET statut_traitement = 'echec', etape_traitement = 'termine',
         message_traitement = $1, traitement_maj_le = now() WHERE id = $2`,
        ['Erreur serveur', id]
      ).catch(() => {});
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
      `SELECT statut_traitement, nb_questions_extraites, pages_total, pages_traitees,
          progression_pct, estimation_secondes, etape_traitement, message_traitement
       FROM sources WHERE id = $1`,
      [id]
    );
    if (source.rows.length === 0) {
      return res.status(404).json({ erreur: 'Source introuvable' });
    }
    const progression = travaux.statut(id);
    res.json({
      statut: source.rows[0].statut_traitement,
      nb_questions: source.rows[0].nb_questions_extraites,
      page: source.rows[0].pages_traitees,
      total_pages: source.rows[0].pages_total,
      pourcentage: Number(source.rows[0].progression_pct || 0),
      estimation_secondes: source.rows[0].estimation_secondes,
      etape: source.rows[0].etape_traitement || progression?.etape || null,
      message: source.rows[0].message_traitement || progression?.message || null,
    });
  } catch (err) {
    console.error('Erreur lors de la lecture du statut :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { traiter, statutSource };
