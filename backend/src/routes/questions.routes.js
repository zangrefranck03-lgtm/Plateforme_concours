const express = require('express');
const router = express.Router();
const {
  listerQuestions, obtenirQuestion, creerQuestion, modifierQuestion, supprimerQuestion,
} = require('../controllers/questions.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

// Gestion complète de la banque (avec reponse_correcte visible) réservée
// à l'admin. Les candidats interagissent avec les questions via
// /api/examens et /api/revisions, qui ne révèlent jamais la bonne réponse
// avant qu'ils n'aient répondu.
router.use(authRequis, adminRequis);

router.get('/', listerQuestions);
router.get('/:id', obtenirQuestion);
router.post('/', creerQuestion);
router.put('/:id', modifierQuestion);
router.delete('/:id', supprimerQuestion);

module.exports = router;
