const express = require('express');
const router = express.Router();
const { listerNiveaux } = require('../controllers/niveaux.controller');

router.get('/', listerNiveaux);

module.exports = router;
