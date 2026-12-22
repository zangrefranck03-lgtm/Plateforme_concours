const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const { genererToken } = require('../src/utils/jwt');
const db = require('../src/config/db');

const pool = nouveauPool();
const CANDIDAT_ID = '00000000-0000-0000-0000-000000000004';
const token = genererToken({ id: CANDIDAT_ID, role: 'candidat' });

let bepcId;
let bacId;
let bepcMatiereId;
let bacMatiereId;
let typeQuestionId;
let themeBepcId;
let autreThemeBepcId;
let themeBacId;

function requete(path) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const req = http.request({
        port,
        path,
        headers: { Authorization: `Bearer ${token}` },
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
      req.end();
    });
  });
}

async function creerQuestion({ niveauId, matiereId, sousThemeId, enonce }) {
  const result = await pool.query(
    `INSERT INTO questions
       (niveau_id, matiere_id, sous_theme_id, type_question_id, enonce, choix, reponse_correcte, statut)
     VALUES ($1, $2, $3, $4, $5, '{"A":"Oui","B":"Non"}'::jsonb, 'A', 'validee')
     RETURNING id`,
    [niveauId, matiereId, sousThemeId, typeQuestionId, enonce]
  );
  return result.rows[0].id;
}

test.before(async () => {
  await viderTables(pool);
  bepcId = (await pool.query("SELECT id FROM niveaux WHERE code = 'BEPC'")).rows[0].id;
  bacId = (await pool.query("SELECT id FROM niveaux WHERE code = 'BAC'")).rows[0].id;
  bepcMatiereId = (await pool.query('SELECT id FROM matieres WHERE niveau_id = $1 ORDER BY ordre LIMIT 1', [bepcId])).rows[0].id;
  bacMatiereId = (await pool.query('SELECT id FROM matieres WHERE niveau_id = $1 ORDER BY ordre LIMIT 1', [bacId])).rows[0].id;
  typeQuestionId = (await pool.query("SELECT id FROM types_question WHERE code = 'qcm'")).rows[0].id;

  themeBepcId = (await pool.query(
    "INSERT INTO sous_themes (matiere_id, nom) VALUES ($1, 'Thème ciblé BEPC') RETURNING id",
    [bepcMatiereId]
  )).rows[0].id;
  autreThemeBepcId = (await pool.query(
    "INSERT INTO sous_themes (matiere_id, nom) VALUES ($1, 'Autre thème BEPC') RETURNING id",
    [bepcMatiereId]
  )).rows[0].id;
  themeBacId = (await pool.query(
    "INSERT INTO sous_themes (matiere_id, nom) VALUES ($1, 'Thème BAC') RETURNING id",
    [bacMatiereId]
  )).rows[0].id;

  await pool.query(
    `INSERT INTO utilisateurs (id, nom_complet, email, mot_de_passe_hash, role, actif, email_verifie)
     VALUES ($1, 'Candidat révisions', 'revisions@test.bf', 'hash', 'candidat', TRUE, TRUE)`,
    [CANDIDAT_ID]
  );
  await pool.query(
    `INSERT INTO abonnements (utilisateur_id, formule, montant, date_debut, date_fin, statut)
     VALUES ($1, 'mensuel', 0, CURRENT_DATE, CURRENT_DATE + 1, 'actif')`,
    [CANDIDAT_ID]
  );
});

test.beforeEach(async () => {
  await pool.query('TRUNCATE TABLE questions CASCADE');
});

test.after(async () => {
  await db.end();
  await pool.end();
});

test('scopes weak topics and revision questions to the selected concours level and topic', async () => {
  const questionBepc = await creerQuestion({
    niveauId: bepcId,
    matiereId: bepcMatiereId,
    sousThemeId: themeBepcId,
    enonce: 'Question déjà pratiquée au BEPC',
  });
  const questionBac = await creerQuestion({
    niveauId: bacId,
    matiereId: bacMatiereId,
    sousThemeId: themeBacId,
    enonce: 'Question déjà pratiquée au BAC',
  });
  await pool.query(
    `INSERT INTO progression_utilisateur
       (utilisateur_id, question_id, nb_vues, nb_reussites, nb_echecs)
     VALUES ($1, $2, 3, 0, 3), ($1, $3, 3, 2, 1)`,
    [CANDIDAT_ID, questionBepc, questionBac]
  );

  const pointsFaibles = await requete(`/api/revisions/points-faibles?niveau_id=${bacId}`);
  assert.equal(pointsFaibles.statut, 200);
  assert.equal(pointsFaibles.corps.length, 1);
  assert.equal(pointsFaibles.corps[0].niveau_id, bacId);
  assert.equal(pointsFaibles.corps[0].sous_theme_id, themeBacId);

  const questionDuTheme = await creerQuestion({
    niveauId: bepcId,
    matiereId: bepcMatiereId,
    sousThemeId: themeBepcId,
    enonce: 'Question à réviser dans le thème ciblé',
  });
  await creerQuestion({
    niveauId: bepcId,
    matiereId: bepcMatiereId,
    sousThemeId: autreThemeBepcId,
    enonce: 'Question dans un autre thème',
  });

  const params = new URLSearchParams({
    niveau_id: String(bepcId),
    matiere_id: String(bepcMatiereId),
    sous_theme_id: String(themeBepcId),
  });
  const questions = await requete(`/api/revisions/aujourdhui?${params.toString()}`);
  assert.equal(questions.statut, 200);
  assert.deepEqual(questions.corps.map((question) => question.id), [questionDuTheme]);
});
