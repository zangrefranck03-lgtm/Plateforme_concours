const express = require('express');
const router = express.Router();
const { creerPaiement, confirmerPaiement, listerPaiements, soumettrePreuve, rejeterPaiement } = require('../controllers/paiements.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.post('/', authRequis, creerPaiement);
router.post('/:id/confirmer', authRequis, adminRequis, confirmerPaiement);
router.post('/preuve', authRequis, soumettrePreuve);
router.post('/:id/rejeter', authRequis, adminRequis, rejeterPaiement);
router.get('/', authRequis, adminRequis, listerPaiements);

module.exports = router;
