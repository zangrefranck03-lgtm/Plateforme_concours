const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const db = require('../src/config/db');

const pool = nouveauPool();
let portTest = 4101;

// Requête HTTP sur l'application, renvoie { statut, corps } (corps JSON
// parsé quand c'est possible).
function requete(path, options = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(portTest++, '127.0.0.1', () => {
      const { port } = server.address();
      const req = http.request({
        hostname: '127.0.0.1',
        port,
        path,
        method: options.method || 'GET',
        headers: options.headers || {},
      }, (res) => {
        let brut = '';
        res.setEncoding('utf8');
        res.on('data', (morceau) => { brut += morceau; });
        res.on('end', () => {
          server.close();
          let corps = null;
          try { corps = brut ? JSON.parse(brut) : null; } catch { corps = brut; }
          resolve({ statut: res.statusCode, corps });
        });
      });
      req.on('error', (error) => { server.close(); reject(error); });
      req.end(options.body);
    });
    server.on('error', reject);
  });
}

function postJson(path, corps, token) {
  const body = JSON.stringify(corps);
  const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) };
  if (token) headers.Authorization = `Bearer ${token}`;
  return requete(path, { method: 'POST', body, headers });
}

const INSCRIPTION = {
  nom_complet: 'Jean Test',
  email: 'jean@test.bf',
  mot_de_passe: 'motdepasse123',
  telephone: '+22670123456',
};

test.before(async () => {
  await viderTables(pool);
});

test.after(async () => {
  await db.end();
  await pool.end();
});

test('inscrit un candidat avec des données valides', async () => {
  const r = await postJson('/api/auth/inscription', INSCRIPTION);
  assert.equal(r.statut, 201);
  assert.equal(r.corps.utilisateur.email, INSCRIPTION.email);
  assert.ok(r.corps.token);
});

test('refuse un doublon d\'email à l\'inscription', async () => {
  const r = await postJson('/api/auth/inscription', INSCRIPTION);
  assert.equal(r.statut, 409);
});

test('connecte un utilisateur avec les bons identifiants', async () => {
  const r = await postJson('/api/auth/connexion', {
    email: INSCRIPTION.email,
    mot_de_passe: INSCRIPTION.mot_de_passe,
  });
  assert.equal(r.statut, 200);
  assert.equal(r.corps.utilisateur.email, INSCRIPTION.email);
  assert.ok(r.corps.token);
});

test('refuse la connexion avec un mauvais mot de passe', async () => {
  const r = await postJson('/api/auth/connexion', {
    email: INSCRIPTION.email,
    mot_de_passe: 'mauvais-mot-de-passe1',
  });
  assert.equal(r.statut, 401);
});

test('refuse l\'accès à une route protégée sans token', async () => {
  const r = await requete('/api/auth/moi');
  assert.equal(r.statut, 401);
});

test('refuse l\'accès avec un token expiré', async () => {
  const tokenExpire = jwt.sign(
    { id: '00000000-0000-0000-0000-000000000000', role: 'candidat' },
    process.env.JWT_SECRET,
    { expiresIn: '-1s' }
  );
  const r = await requete('/api/auth/moi', {
    headers: { Authorization: `Bearer ${tokenExpire}` },
  });
  assert.equal(r.statut, 401);
});
