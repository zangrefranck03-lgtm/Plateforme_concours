const express = require('express');
const router = express.Router();
const { listerTypesQuestion } = require('../controllers/types-question.controller');

router.get('/', listerTypesQuestion);

module.exports = router;
