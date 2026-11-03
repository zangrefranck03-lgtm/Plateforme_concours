const express = require('express');
const router = express.Router();
const {
  inscription, connexion, deconnexion, profil, verifierEmail, renvoyerCodeVerification,
  motDePasseOublie, reinitialiserMotDePasse, changerMotDePasse,
} = require('../controllers/auth.controller');
const { authRequis } = require('../middleware/auth');
const { limiteurConnexion, limiteurInscription, limiteurVerification, limiteurRenvoiCode, limiteurMotDePasseOublie } = require('../middleware/rateLimit');

router.post('/inscription', limiteurInscription, inscription);
router.post('/connexion', limiteurConnexion, connexion);
router.post('/mot-de-passe-oublie', limiteurConnexion, limiteurMotDePasseOublie, motDePasseOublie);
router.post('/reinitialiser-mot-de-passe', limiteurConnexion, reinitialiserMotDePasse);
router.post('/changer-mot-de-passe', authRequis, changerMotDePasse);
router.post('/deconnexion', authRequis, deconnexion);
router.post('/verifier-email', authRequis, limiteurVerification, verifierEmail);
router.post('/renvoyer-code-verification', authRequis, limiteurRenvoiCode, renvoyerCodeVerification);
router.get('/moi', authRequis, profil);

module.exports = router;
