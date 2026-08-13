const express = require('express');
const router = express.Router();
const { listerSources, creerSource, modifierSource } = require('../controllers/sources.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.use(authRequis, adminRequis);

router.get('/', listerSources);
router.post('/', creerSource);
router.patch('/:id', modifierSource);

module.exports = router;
