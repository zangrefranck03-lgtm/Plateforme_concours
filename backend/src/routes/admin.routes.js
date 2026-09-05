const express = require('express');
const router = express.Router();
const { statistiques } = require('../controllers/admin.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.use(authRequis, adminRequis);

router.get('/stats', statistiques);

module.exports = router;
