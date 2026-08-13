const express = require('express');
const router = express.Router();
const { inscription, connexion, profil } = require('../controllers/auth.controller');
const { authRequis } = require('../middleware/auth');
const { limiteurConnexion, limiteurInscription } = require('../middleware/rateLimit');

router.post('/inscription', limiteurInscription, inscription);
router.post('/connexion', limiteurConnexion, connexion);
router.get('/moi', authRequis, profil);

module.exports = router;
