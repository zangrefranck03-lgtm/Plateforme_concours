const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test'; // tolère les jetons sans session, réservé aux tests
process.env.JWT_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
process.env.CORS_ORIGIN = 'http://localhost:5173';

const { app } = require('../src/server');
const { genererToken } = require('../src/utils/jwt');

// POST /api/sources est protégé par authRequis + adminRequis.
// Avec un corps vide, creerSource renvoie 400 AVANT de toucher la base :
// le code 400 prouve donc que l'appelant a franchi les deux gardes d'auth.
function requeteAdmin(token) {
  const body = JSON.stringify({});
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) };
      if (token) headers.Authorization = `Bearer ${token}`;
      const req = http.request({
        port,
        path: '/api/sources',
        method: 'POST',
        headers,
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
      req.end(body);
    });
  });
}

test('refuse un visiteur anonyme sur une route admin', async () => {
  assert.equal(await requeteAdmin(null), 401);
});

test('refuse un candidat sur une route admin', async () => {
  const token = genererToken({ id: 'test-user', role: 'candidat' });
  assert.equal(await requeteAdmin(token), 403);
});

test('refuse un role inconnu sur une route admin', async () => {
  const token = genererToken({ id: 'test-x', role: 'inconnu' });
  assert.equal(await requeteAdmin(token), 403);
});

test('laisse passer un admin jusqu a la validation du corps', async () => {
  const token = genererToken({ id: 'test-admin', role: 'admin' });
  assert.equal(await requeteAdmin(token), 400);
});
