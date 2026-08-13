const express = require('express');
const router = express.Router();
const { creerPaiement, confirmerPaiement, listerPaiements } = require('../controllers/paiements.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.post('/', authRequis, creerPaiement);
router.post('/:id/confirmer', authRequis, adminRequis, confirmerPaiement);
router.get('/', authRequis, adminRequis, listerPaiements);

module.exports = router;
