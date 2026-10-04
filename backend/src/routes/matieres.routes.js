const express = require('express');
const router = express.Router();
const { listerMatieres, listerTousSousThemes, listerSousThemes, creerMatiere, creerSousTheme } = require('../controllers/matieres.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.get('/', listerMatieres);
router.get('/sous-themes', listerTousSousThemes);
router.get('/:id/sous-themes', listerSousThemes);
router.post('/', authRequis, adminRequis, creerMatiere);
router.post('/:id/sous-themes', authRequis, adminRequis, creerSousTheme);

module.exports = router;
