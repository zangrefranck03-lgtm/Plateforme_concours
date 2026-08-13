const express = require('express');
const router = express.Router();
const { fileDuJour, repondre, statistiques, statistiquesParMatiere, pointsFaibles } = require('../controllers/revisions.controller');
const { authRequis } = require('../middleware/auth');

router.use(authRequis);

router.get('/aujourdhui', fileDuJour);
router.post('/repondre', repondre);
router.get('/statistiques', statistiques);
router.get('/matieres', statistiquesParMatiere);
router.get('/points-faibles', pointsFaibles);

module.exports = router;
