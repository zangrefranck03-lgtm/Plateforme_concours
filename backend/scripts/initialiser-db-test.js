// Recrée la base de test (concours_test) puis applique le schéma complet.
// Ne touche JAMAIS à concours_dev : la base cible est concours_test, déduite
// de DATABASE_URL (ou fournie via TEST_DATABASE_URL).

require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');
const { TEST_DATABASE_URL } = require('../test/db-test');

async function main() {
  const url = new URL(TEST_DATABASE_URL);
  const dbName = url.pathname.slice(1);
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error(`Nom de base de test invalide : "${dbName}"`);
  }

  // Connexion à la base de maintenance "postgres" pour pouvoir supprimer
  // puis recréer la base de test.
  const maintenanceUrl = new URL(TEST_DATABASE_URL);
  maintenanceUrl.pathname = '/postgres';
  const maintenance = new Pool({ connectionString: maintenanceUrl.toString() });
  await maintenance.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`);
  await maintenance.query(`CREATE DATABASE ${dbName}`);
  await maintenance.end();

  const schema = await fs.readFile(path.join(__dirname, '..', 'schema.sql'), 'utf8');
  const cible = new Pool({ connectionString: TEST_DATABASE_URL });
  await cible.query(schema);
  await cible.end();

  console.log(`Base de test "${dbName}" initialisée.`);
}

main().catch((error) => {
  console.error(`Initialisation de la base de test impossible : ${error.message}`);
  process.exitCode = 1;
});
