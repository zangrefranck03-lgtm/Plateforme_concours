const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.JWT_SECRET = 'test-secret';
process.env.CORS_ORIGIN = 'http://localhost:5173';

const { app } = require('../src/server');
const { genererToken } = require('../src/utils/jwt');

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
      req.end();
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