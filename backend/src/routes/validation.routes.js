const express = require('express');
const router = express.Router();
const { fileAttente, valider, validerMasse, modifier, rejeter } = require('../controllers/validation.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.use(authRequis, adminRequis);

router.get('/file', fileAttente);
router.post('/valider-en-masse', validerMasse);
router.post('/:id/valider', valider);
router.patch('/:id/modifier', modifier);
router.post('/:id/rejeter', rejeter);

module.exports = router;
