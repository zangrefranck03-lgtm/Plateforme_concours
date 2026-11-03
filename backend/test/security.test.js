const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

process.env.NODE_ENV = 'test'; // tolère les jetons sans session, réservé aux tests
process.env.JWT_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.PAYMENT_WEBHOOK_SECRET = 'payment-test-secret';

const { app } = require('../src/server');
const { genererToken, genererTokenReinitialisation } = require('../src/utils/jwt');

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const req = http.request({
        port,
        path,
        method: options.method || 'GET',
        headers: options.headers || {}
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
      req.end(options.body);
    });
  });
}

test('refuse une route protegee sans token', async () => {
  assert.equal(await request('/api/auth/moi'), 401);
});

test('refuse un token invalide', async () => {
  assert.equal(await request('/api/auth/moi', {
    headers: { Authorization: 'Bearer token-invalide' }
  }), 401);
});

test('refuse un jeton de reinitialisation comme jeton de session', async () => {
  const token = genererTokenReinitialisation('test-user');
  assert.equal(await request('/api/auth/moi', {
    headers: { Authorization: `Bearer ${token}` }
  }), 401);
});

test('refuse un candidat sur une route admin', async () => {
  const token = genererToken({ id: 'test-user', role: 'candidat' });
  assert.equal(await request('/api/validation/file', {
    headers: { Authorization: `Bearer ${token}` }
  }), 403);
});

test('valide les champs d’inscription avant la base de donnees', async () => {
  assert.equal(await request('/api/auth/inscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  }), 400);
});

test('verifie le webhook paiement sur le corps brut signe', async () => {
  const body = Buffer.from(JSON.stringify({ statut: 'reussi' }));
  const signature = crypto
    .createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET)
    .update(body)
    .digest('hex');

  assert.equal(await request('/api/paiements/webhook', {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': body.length,
      'x-payment-signature': signature
    }
  }), 400);
});

test('exige un email pour la demande de reinitialisation', async () => {
  const body = JSON.stringify({});
  assert.equal(await request('/api/auth/mot-de-passe-oublie', {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
  }), 400);
});

test('refuse une reinitialisation avec un jeton invalide', async () => {
  const body = JSON.stringify({ jeton: 'jeton-invalide', nouveau_mot_de_passe: 'motdepasse123' });
  assert.equal(await request('/api/auth/reinitialiser-mot-de-passe', {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
  }), 400);
});
