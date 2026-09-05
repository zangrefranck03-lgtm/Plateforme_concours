const express = require('express');
const router = express.Router();
const { fileDuJour, repondre, statistiques, statistiquesParMatiere, pointsFaibles } = require('../controllers/revisions.controller');
const { authRequis } = require('../middleware/auth');
const { abonnementActifRequis } = require('../middleware/abonnement');

router.use(authRequis);

// Contenu payant : servir et répondre aux questions nécessitent un
// abonnement actif. Les statistiques restent lisibles pour que le
// tableau de bord candidat s'affiche même sans abonnement actif.
router.get('/aujourdhui', abonnementActifRequis, fileDuJour);
router.post('/repondre', abonnementActifRequis, repondre);
router.get('/statistiques', statistiques);
router.get('/matieres', statistiquesParMatiere);
router.get('/points-faibles', pointsFaibles);

module.exports = router;
