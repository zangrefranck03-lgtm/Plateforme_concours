// Pool de connexions PostgreSQL, réutilisé partout dans l'app.
// Toute la config vient de la variable DATABASE_URL (.env) —
// c'est cette seule ligne qu'on changera au moment du déploiement.

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Erreur inattendue sur le pool PostgreSQL :', err);
});

module.exports = pool;
