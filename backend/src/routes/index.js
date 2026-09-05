const express = require('express');
const router = express.Router();

const niveauxRoutes = require('./niveaux.routes');
const matieresRoutes = require('./matieres.routes');
const questionsRoutes = require('./questions.routes');
const validationRoutes = require('./validation.routes');
const authRoutes = require('./auth.routes');
const typesQuestionRoutes = require('./types-question.routes');
const concoursRoutes = require('./concours.routes');
const sourcesRoutes = require('./sources.routes');
const abonnementsRoutes = require('./abonnements.routes');
const paiementsRoutes = require('./paiements.routes');
const examensRoutes = require('./examens.routes');
const revisionsRoutes = require('./revisions.routes');
const gamificationRoutes = require('./gamification.routes');
const badgesRoutes = require('./badges.routes');
const objectifRoutes = require('./objectif.routes');
const generationRoutes = require('./generation.routes');
const adminRoutes = require('./admin.routes');

// Toutes les ressources du backend V1 sont montées ici.
router.use('/niveaux', niveauxRoutes);
router.use('/matieres', matieresRoutes);
router.use('/questions', questionsRoutes);
router.use('/validation', validationRoutes);
router.use('/auth', authRoutes);
router.use('/types-question', typesQuestionRoutes);
router.use('/concours', concoursRoutes);
router.use('/sources', sourcesRoutes);
router.use('/abonnements', abonnementsRoutes);
router.use('/paiements', paiementsRoutes);
router.use('/examens', examensRoutes);
router.use('/revisions', revisionsRoutes);
router.use('/gamification', gamificationRoutes);
router.use('/badges', badgesRoutes);
router.use('/objectif', objectifRoutes);
router.use('/generation', generationRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
