const express = require('express');
const router = express.Router();
const { monObjectif, definirObjectif } = require('../controllers/objectif.controller');
const { authRequis } = require('../middleware/auth');

router.use(authRequis);
router.get('/moi', monObjectif);
router.put('/', definirObjectif);

module.exports = router;
