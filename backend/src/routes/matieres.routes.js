const express = require('express');
const router = express.Router();
const { listerMatieres, listerSousThemes } = require('../controllers/matieres.controller');

router.get('/', listerMatieres);
router.get('/:id/sous-themes', listerSousThemes);

module.exports = router;
