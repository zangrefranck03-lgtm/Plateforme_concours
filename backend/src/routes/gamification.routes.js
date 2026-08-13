const express = require('express');
const router = express.Router();
const { monProfil } = require('../controllers/gamification.controller');
const { authRequis } = require('../middleware/auth');

router.get('/moi', authRequis, monProfil);

module.exports = router;
