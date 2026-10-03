const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const db = require('../src/config/db');

const pool = nouveauPool();

let paiementId, abonnementId;

// Recalcule la signature HMAC-SHA256 hexadécimale attendue par
// signatureValide() (paiements.controller.js) sur le corps brut.
function signer(corps) {
  return crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET).update(corps).digest('hex');
}

function requeteWebhook(corps, entetes = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const req = http.request({
        port,
        path: '/api/paiements/webhook',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': corps.length, ...entetes },
      }, (res) => {
        let brut = '';
        res.setEncoding('utf8');
        res.on('data', (morceau) => { brut += morceau; });
        res.on('end', () => {
          server.close();
          let corpsJson = null;
          try { corpsJson = brut ? JSON.parse(brut) : null; } catch { corpsJson = brut; }
          resolve({ statut: res.statusCode, corps: corpsJson });
        });
      });
      req.on('error', (error) => { server.close(); reject(error); });
      req.end(corps);
    });
  });
}

test.before(async () => {
  await viderTables(pool);
  // Prépare un paiement "en attente" rattaché à un abonnement : le webhook
  // valide doit pouvoir le faire passer à "reussi" et activer l'abonnement.
  const utilisateur = await pool.query(
    "INSERT INTO utilisateurs (nom_complet, email, mot_de_passe_hash) VALUES ('Acheteur', 'acheteur@test.bf', 'x') RETURNING id"
  );
  const abonnement = await pool.query(
    `INSERT INTO abonnements (utilisateur_id, formule, montant, date_debut, date_fin, statut)
     VALUES ($1, 'mensuel', 2000, CURRENT_DATE, CURRENT_DATE + 30, 'expire') RETURNING id`,
    [utilisateur.rows[0].id]
  );
  abonnementId = abonnement.rows[0].id;
  const paiement = await pool.query(
    `INSERT INTO paiements (abonnement_id, montant, moyen_paiement, statut)
     VALUES ($1, 2000, 'orange_money', 'en_attente') RETURNING id`,
    [abonnementId]
  );
  paiementId = paiement.rows[0].id;
});

test.after(async () => {
  await db.end();
  await pool.end();
});

test('refuse un webhook dont la signature HMAC est invalide', async () => {
  const corps = Buffer.from(JSON.stringify({ paiement_id: paiementId, statut: 'reussi', montant: 2000 }));
  const r = await requeteWebhook(corps, { 'x-payment-signature': 'mauvaise-signature' });
  assert.equal(r.statut, 401);
});

test('accepte un webhook dont la signature HMAC est valide', async () => {
  const corps = Buffer.from(JSON.stringify({
    paiement_id: paiementId,
    statut: 'reussi',
    montant: 2000,
    reference_transaction: 'TX-1',
  }));
  const r = await requeteWebhook(corps, { 'x-payment-signature': signer(corps) });
  assert.equal(r.statut, 200);

  const paiement = await pool.query('SELECT statut FROM paiements WHERE id = $1', [paiementId]);
  assert.equal(paiement.rows[0].statut, 'reussi');
  const abonnement = await pool.query('SELECT statut FROM abonnements WHERE id = $1', [abonnementId]);
  assert.equal(abonnement.rows[0].statut, 'actif');
});
