const express = require('express');
const router = express.Router();
const { catalogue, mesBadges } = require('../controllers/badges.controller');
const { authRequis } = require('../middleware/auth');

router.use(authRequis);
router.get('/', catalogue);
router.get('/moi', mesBadges);

module.exports = router;
