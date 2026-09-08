const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

process.env.JWT_SECRET = 'test-secret';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.PAYMENT_WEBHOOK_SECRET = 'payment-test-secret';

const { app } = require('../src/server');

// Recalcule la signature HMAC-SHA256 hexadécimale attendue par
// signatureValide() (paiements.controller.js) sur le corps brut.
function signer(corps) {
  return crypto
    .createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET)
    .update(corps)
    .digest('hex');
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
        res.resume();
        res.on('end', () => {
          server.close();
          resolve(res.statusCode);
        });
      });
      req.on('error', (error) => {
        server.close();
        reject(error);
      });
      req.end(corps);
    });
  });
}

const evenement = Buffer.from(JSON.stringify({ paiement_id: 'p-1', statut: 'reussi', montant: 2000 }));

test('refuse un webhook sans signature', async () => {
  assert.equal(await requeteWebhook(evenement), 401);
});

test('refuse un webhook avec une signature invalide', async () => {
  assert.equal(await requeteWebhook(evenement, { 'x-payment-signature': 'mauvaise-signature' }), 401);
});

test('refuse un webhook dont le corps a ete modifie apres signature', async () => {
  const signature = signer(evenement);
  const corpsAltere = Buffer.from(JSON.stringify({ paiement_id: 'p-2', statut: 'reussi', montant: 1 }));
  assert.equal(await requeteWebhook(corpsAltere, { 'x-payment-signature': signature }), 401);
});

test('refuse un webhook bien signe mais au JSON invalide', async () => {
  const corps = Buffer.from('pas du json');
  assert.equal(await requeteWebhook(corps, { 'x-payment-signature': signer(corps) }), 400);
});

test('refuse un webhook bien signe mais incomplet', async () => {
  const corps = Buffer.from(JSON.stringify({ paiement_id: 'p-1' }));
  assert.equal(await requeteWebhook(corps, { 'x-payment-signature': signer(corps) }), 400);
});
