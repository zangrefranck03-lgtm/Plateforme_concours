const express = require('express');
const router = express.Router();
const {
  listerConcours, listerSessions, creerConcours, creerSession,
} = require('../controllers/concours.controller');
const { authRequis, adminRequis } = require('../middleware/auth');

router.get('/', listerConcours);
router.get('/:id/sessions', listerSessions);
router.post('/', authRequis, adminRequis, creerConcours);
router.post('/:id/sessions', authRequis, adminRequis, creerSession);

module.exports = router;
