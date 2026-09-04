require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const pool = require('../src/config/db');

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL est manquante. Copiez backend/.env.example vers backend/.env.');
  }

  const schemaPath = path.join(__dirname, '..', 'schema.sql');
  const schema = await fs.readFile(schemaPath, 'utf8');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(schema);
    await client.query('COMMIT');
    console.log('✅ Schéma PostgreSQL appliqué avec succès.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`❌ Initialisation impossible : ${error.message}`);
  process.exitCode = 1;
});