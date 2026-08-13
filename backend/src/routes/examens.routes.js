const express = require('express');
const router = express.Router();
const {
  demarrerExamen, repondre, terminerExamen, obtenirExamen, mesExamens,
} = require('../controllers/examens.controller');
const { authRequis } = require('../middleware/auth');

router.use(authRequis);

router.post('/', demarrerExamen);
router.get('/moi', mesExamens);
router.get('/:id', obtenirExamen);
router.post('/:id/reponses', repondre);
router.post('/:id/terminer', terminerExamen);

module.exports = router;
