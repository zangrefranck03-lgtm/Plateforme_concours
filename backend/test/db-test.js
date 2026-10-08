// Aide partagée pour les tests qui touchent la base de données.
// Tous ces tests s'exécutent contre une base de test dédiée (concours_test),
// jamais contre la base de développement (concours_dev).

require('dotenv').config(); // charge .env si présent, sans écraser les variables déjà posées

const { Pool } = require('pg');

// Déduit l'URL de la base de test : TEST_DATABASE_URL si fournie, sinon
// l'URL de développement (DATABASE_URL) avec la base remplacée par
// "concours_test".
function urlBaseTest() {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const dev = process.env.DATABASE_URL;
  if (!dev) {
    throw new Error('DATABASE_URL introuvable : copiez backend/.env.example vers backend/.env.');
  }
  const url = new URL(dev);
  url.pathname = '/concours_test';
  return url.toString();
}

const TEST_DATABASE_URL = urlBaseTest();

// À appeler AVANT require('../src/server') pour que db.js pointe sur la
// base de test et que les secrets de test soient en place.
function configurerEnvironnementTest() {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = TEST_DATABASE_URL;
  process.env.JWT_SECRET = 'test-jwt-0123456789abcdef0123456789abcdef0123456789';
  process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
  process.env.PAYMENT_WEBHOOK_SECRET = 'test-paiement-0123456789abcdef0123456789abcdef01234567';
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
}

function nouveauPool() {
  return new Pool({ connectionString: TEST_DATABASE_URL });
}

// Vide toutes les tables de données, en conservant les données de
// référence (niveaux, matières, types de question, badges) semées par
// schema.sql.
async function viderTables(pool) {
  await pool.query(`
    TRUNCATE TABLE
      utilisateurs, sessions, sous_themes, concours, sessions_concours,
      sources, questions, traitements_ia, abonnements, paiements,
      examens_blancs, examen_questions, tentatives_questions,
      progression_utilisateur, gamification_utilisateur,
      utilisateur_badges, objectif_utilisateur
    RESTART IDENTITY CASCADE
  `);
}

module.exports = {
  TEST_DATABASE_URL,
  configurerEnvironnementTest,
  nouveauPool,
  viderTables,
};
