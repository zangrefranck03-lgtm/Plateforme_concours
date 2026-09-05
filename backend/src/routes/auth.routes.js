const express = require('express');
const router = express.Router();
const {
  inscription, connexion, profil, motDePasseOublie, reinitialiserMotDePasse, changerMotDePasse,
} = require('../controllers/auth.controller');
const { authRequis } = require('../middleware/auth');
const { limiteurConnexion, limiteurInscription } = require('../middleware/rateLimit');

router.post('/inscription', limiteurInscription, inscription);
router.post('/connexion', limiteurConnexion, connexion);
router.post('/mot-de-passe-oublie', limiteurConnexion, motDePasseOublie);
router.post('/reinitialiser-mot-de-passe', limiteurConnexion, reinitialiserMotDePasse);
router.post('/changer-mot-de-passe', authRequis, changerMotDePasse);
router.get('/moi', authRequis, profil);

module.exports = router;
