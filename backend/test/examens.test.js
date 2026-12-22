const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const { genererToken } = require('../src/utils/jwt');
const db = require('../src/config/db');

const pool = nouveauPool();
const CANDIDAT_ID = '00000000-0000-0000-0000-000000000003';
const token = genererToken({ id: CANDIDAT_ID, role: 'candidat' });

let niveauId;
let matiereId;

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

function postJson(path, corps = {}) {
  const body = JSON.stringify(corps);
  return requete(path, {
    method: 'POST',
    body,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    },
  });
}

async function creerQuestions(nb, typeReponse = 'unique', reponseCorrecte = 'A') {
  const typeQuestion = await pool.query("SELECT id FROM types_question WHERE code = 'qcm'");
  await pool.query(
    `INSERT INTO questions (niveau_id, matiere_id, type_question_id, enonce, choix, reponse_correcte, type_reponse, statut)
     SELECT $1, $2, $3, 'Question ' || serie, '{"A":"Oui","B":"Non","C":"Peut-être"}'::jsonb, $5, $6, 'validee'
     FROM generate_series(1, $4) AS serie`,
    [niveauId, matiereId, typeQuestion.rows[0].id, nb, reponseCorrecte, typeReponse]
  );
}

test.before(async () => {
  await viderTables(pool);
  niveauId = (await pool.query("SELECT id FROM niveaux WHERE code = 'BEPC'")).rows[0].id;
  matiereId = (await pool.query(
    "SELECT id FROM matieres WHERE nom = 'Mathématiques' AND niveau_id = $1",
    [niveauId]
  )).rows[0].id;
  await pool.query(
    `INSERT INTO utilisateurs (id, nom_complet, email, mot_de_passe_hash, role, actif, email_verifie)
     VALUES ($1, 'Candidat examen', 'examen@test.bf', 'hash', 'candidat', TRUE, TRUE)`,
    [CANDIDAT_ID]
  );
  await pool.query(
    `INSERT INTO abonnements (utilisateur_id, formule, montant, date_debut, date_fin, statut)
     VALUES ($1, 'mensuel', 0, CURRENT_DATE, CURRENT_DATE + 1, 'actif')`,
    [CANDIDAT_ID]
  );
});

test.beforeEach(async () => {
  await pool.query('TRUNCATE TABLE examens_blancs, questions CASCADE');
});

test.after(async () => {
  await db.end();
  await pool.end();
});

test('démarre toujours un examen de 50 questions avec une limite de 60 minutes', async () => {
  await creerQuestions(55);

  const demarrage = await postJson('/api/examens', {
    niveau_id: niveauId,
    matiere_id: matiereId,
    nb_questions: 10,
    bareme: 20,
  });

  assert.equal(demarrage.statut, 201);
  assert.equal(demarrage.corps.questions.length, 50);
  assert.equal(demarrage.corps.examen.duree_secondes, 3600);
  assert.equal(Number(demarrage.corps.examen.bareme), 50);

  const detail = await requete(`/api/examens/${demarrage.corps.examen.id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(detail.statut, 200);
  assert.equal(detail.corps.questions.length, 50);
  assert.ok(detail.corps.questions.every((question) => question.id));
  assert.ok(detail.corps.questions.every((question) => !('reponse_correcte' in question)));
});

test('refuse de démarrer un examen s’il manque des questions validées', async () => {
  await creerQuestions(49);

  const demarrage = await postJson('/api/examens', { niveau_id: niveauId });

  assert.equal(demarrage.statut, 422);
  assert.match(demarrage.corps.erreur, /50 questions validées/);
  const examens = await pool.query('SELECT COUNT(*)::int AS total FROM examens_blancs');
  assert.equal(examens.rows[0].total, 0);
});

test('refuse les réponses après la limite et plafonne la durée finale à 60 minutes', async () => {
  await creerQuestions(50);
  const demarrage = await postJson('/api/examens', { niveau_id: niveauId });
  assert.equal(demarrage.statut, 201);

  const examenId = demarrage.corps.examen.id;
  const questionId = demarrage.corps.questions[0].id;
  await pool.query(
    "UPDATE examens_blancs SET date_debut = now() - INTERVAL '61 minutes' WHERE id = $1",
    [examenId]
  );

  const reponse = await postJson(`/api/examens/${examenId}/reponses`, {
    question_id: questionId,
    reponse_donnee: 'A',
  });
  assert.equal(reponse.statut, 409);
  assert.match(reponse.corps.erreur, /temps est écoulé/);

  const enregistree = await pool.query(
    'SELECT reponse_utilisateur FROM examen_questions WHERE examen_id = $1 AND question_id = $2',
    [examenId, questionId]
  );
  assert.equal(enregistree.rows[0].reponse_utilisateur, null);

  const finalisation = await postJson(`/api/examens/${examenId}/terminer`);
  assert.equal(finalisation.statut, 200);
  assert.equal(finalisation.corps.duree_secondes, 3600);
  assert.equal(finalisation.corps.nb_non_reponses, 50);
});

test('accepte plusieurs choix, autorise la soumission anticipée avec des blancs et note sur 50', async () => {
  await creerQuestions(50, 'multiple', 'A,C');
  const demarrage = await postJson('/api/examens', { niveau_id: niveauId });
  assert.equal(demarrage.statut, 201);

  const examenId = demarrage.corps.examen.id;
  const questionId = demarrage.corps.questions[0].id;
  const partielle = await postJson(`/api/examens/${examenId}/reponses`, {
    question_id: questionId,
    reponse_donnee: 'A',
  });
  assert.equal(partielle.statut, 200);
  assert.equal(partielle.corps.est_correcte, false);

  const reponseMultiple = await postJson(`/api/examens/${examenId}/reponses`, {
    question_id: questionId,
    reponse_donnee: 'C,A',
  });
  assert.equal(reponseMultiple.statut, 200);
  assert.equal(reponseMultiple.corps.est_correcte, true);

  const reponseInvalide = await postJson(`/api/examens/${examenId}/reponses`, {
    question_id: questionId,
    reponse_donnee: ['A', 'C'],
  });
  assert.equal(reponseInvalide.statut, 400);
  const reponseConservee = await pool.query(
    'SELECT reponse_utilisateur FROM examen_questions WHERE examen_id = $1 AND question_id = $2',
    [examenId, questionId]
  );
  assert.equal(reponseConservee.rows[0].reponse_utilisateur, 'C,A');

  const effacement = await postJson(`/api/examens/${examenId}/reponses`, {
    question_id: questionId,
    reponse_donnee: null,
  });
  assert.equal(effacement.statut, 200);
  assert.equal(effacement.corps.est_correcte, null);

  await postJson(`/api/examens/${examenId}/reponses`, {
    question_id: questionId,
    reponse_donnee: 'A,C',
  });
  const soumission = await postJson(`/api/examens/${examenId}/terminer`);

  assert.equal(soumission.statut, 200);
  assert.equal(Number(soumission.corps.bareme), 50);
  assert.equal(Number(soumission.corps.note), 1);
  assert.equal(soumission.corps.nb_bonnes_reponses, 1);
  assert.equal(soumission.corps.nb_non_reponses, 49);
});
