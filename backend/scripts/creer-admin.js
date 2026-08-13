// Crée (ou met à jour) un compte administrateur directement en base.
// Usage : node scripts/creer-admin.js "Nom Complet" email@exemple.com motdepasse
//
// Volontairement hors des routes HTTP publiques : un admin ne doit jamais
// pouvoir être créé via l'API elle-même.

require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');

async function main() {
  const [, , nomComplet, email, motDePasse] = process.argv;

  if (!nomComplet || !email || !motDePasse) {
    console.error('Usage : node scripts/creer-admin.js "Nom Complet" email@exemple.com motdepasse');
    process.exit(1);
  }
  if (motDePasse.length < 8) {
    console.error('Le mot de passe doit contenir au moins 8 caractères.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(motDePasse, 10);

  const existant = await pool.query('SELECT id FROM utilisateurs WHERE email = $1', [email.toLowerCase()]);

  if (existant.rows.length > 0) {
    await pool.query(
      `UPDATE utilisateurs SET mot_de_passe_hash = $1, role = 'admin', nom_complet = $2, actif = TRUE
       WHERE email = $3`,
      [hash, nomComplet, email.toLowerCase()]
    );
    console.log(`Compte existant mis à jour en admin : ${email}`);
  } else {
    await pool.query(
      `INSERT INTO utilisateurs (nom_complet, email, mot_de_passe_hash, role)
       VALUES ($1, $2, $3, 'admin')`,
      [nomComplet, email.toLowerCase(), hash]
    );
    console.log(`Compte admin créé : ${email}`);
  }

  await pool.end();
}

main().catch((err) => {
  console.error('Erreur :', err);
  process.exit(1);
});
