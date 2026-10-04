const express = require('express');
const router = express.Router();
const { lacunes, generer, genererConcours } = require('../controllers/generation.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.use(authRequis, adminRequis);

router.get('/lacunes', lacunes);
router.post('/', generer);
router.post('/concours', genererConcours);

module.exports = router;
