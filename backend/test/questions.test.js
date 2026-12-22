const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const { genererToken } = require('../src/utils/jwt');
const db = require('../src/config/db');

const pool = nouveauPool();

const ADMIN_ID = '00000000-0000-0000-0000-000000000001';
const CANDIDAT_ID = '00000000-0000-0000-0000-000000000002';

let bepcId, bacId, mathsId, philoId, qcmId;

function requete(path, options = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const req = http.request({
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
  });
}

function postJson(path, corps, token) {
  const body = JSON.stringify(corps);
  const headers = { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) };
  if (token) headers.Authorization = `Bearer ${token}`;
  return requete(path, { method: 'POST', body, headers });
}

test.before(async () => {
  await viderTables(pool);
  // Identifiants des données de référence semées par schema.sql.
  const bepc = await pool.query("SELECT id FROM niveaux WHERE code = 'BEPC'");
  const bac = await pool.query("SELECT id FROM niveaux WHERE code = 'BAC'");
  bepcId = bepc.rows[0].id;
  bacId = bac.rows[0].id;
  const maths = await pool.query("SELECT id FROM matieres WHERE nom = 'Mathématiques' AND niveau_id = $1", [bepcId]);
  const philo = await pool.query("SELECT id FROM matieres WHERE nom = 'Philosophie' AND niveau_id = $1", [bacId]);
  mathsId = maths.rows[0].id;
  philoId = philo.rows[0].id;
  const qcm = await pool.query("SELECT id FROM types_question WHERE code = 'qcm'");
  qcmId = qcm.rows[0].id;
});

// Chaque test part d'une table questions vide : aucun couplage entre eux.
test.beforeEach(async () => {
  await pool.query('TRUNCATE TABLE questions CASCADE');
});

test.after(async () => {
  await db.end();
  await pool.end();
});

test('crée une question en tant qu\'admin', async () => {
  const token = genererToken({ id: ADMIN_ID, role: 'admin' });
  const r = await postJson('/api/questions', {
    niveau_id: bepcId,
    matiere_id: mathsId,
    type_question_id: qcmId,
    enonce: 'Combien font 2 + 2 ?',
    reponse_correcte: 'A',
    choix: { A: '4', B: '5', C: '6', D: '7' },
  }, token);
  assert.equal(r.statut, 201);
  assert.equal(r.corps.enonce, 'Combien font 2 + 2 ?');
  assert.equal(r.corps.statut, 'en_attente');
});

test('refuse la création de question à un non-admin', async () => {
  const token = genererToken({ id: CANDIDAT_ID, role: 'candidat' });
  const r = await postJson('/api/questions', {
    niveau_id: bepcId,
    matiere_id: mathsId,
    type_question_id: qcmId,
    enonce: 'Question interdite ?',
    reponse_correcte: 'A',
  }, token);
  assert.equal(r.statut, 403);
});

test('filtre les questions par matiere_id et niveau_id', async () => {
  const token = genererToken({ id: ADMIN_ID, role: 'admin' });

  // 2 questions en Mathématiques (BEPC), 1 en Philosophie (BAC).
  for (const enonce of ['Énoncé maths 1', 'Énoncé maths 2']) {
    await pool.query(
      `INSERT INTO questions (niveau_id, matiere_id, type_question_id, enonce, reponse_correcte)
       VALUES ($1, $2, $3, $4, 'A')`,
      [bepcId, mathsId, qcmId, enonce]
    );
  }
  await pool.query(
    `INSERT INTO questions (niveau_id, matiere_id, type_question_id, enonce, reponse_correcte)
     VALUES ($1, $2, $3, $4, 'A')`,
    [bacId, philoId, qcmId, 'Énoncé philo 1']
  );

  const r = await requete(`/api/questions?matiere_id=${mathsId}&niveau_id=${bepcId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(r.statut, 200);
  assert.equal(r.corps.donnees.length, 2);
  for (const q of r.corps.donnees) {
    assert.equal(q.matiere_id, mathsId);
    assert.equal(q.niveau_id, bepcId);
  }
});

test('empêche de rendre incohérente une question déjà publiée', async () => {
  const token = genererToken({ id: ADMIN_ID, role: 'admin' });
  const inserted = await pool.query(
    `INSERT INTO questions (niveau_id, matiere_id, type_question_id, enonce, choix, reponse_correcte, statut)
     VALUES ($1, $2, $3, 'Question validée ?', '{"A":"Oui","B":"Non"}', 'A', 'validee')
     RETURNING id`,
    [bepcId, mathsId, qcmId]
  );
  const response = await requete(`/api/questions/${inserted.rows[0].id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reponse_correcte: 'C' }),
  });

  assert.equal(response.statut, 400);
  assert.match(response.corps.erreur, /ne correspond pas aux choix/);
});
