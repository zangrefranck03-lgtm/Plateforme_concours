const express = require('express');
const router = express.Router();
const { monAbonnement, creerAbonnement, listerTousAbonnements } = require('../controllers/abonnements.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.get('/moi', authRequis, monAbonnement);
router.post('/', authRequis, creerAbonnement);
router.get('/', authRequis, adminRequis, listerTousAbonnements);

module.exports = router;
