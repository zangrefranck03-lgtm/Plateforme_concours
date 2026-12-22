const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const { genererToken } = require('../src/utils/jwt');
const { enregistrerQuestions } = require('../src/services/questions.service');
const { filtrerDoublons } = require('../src/services/doublons.service');
const { traiterSource } = require('../src/services/import.service');

const pool = nouveauPool();
const ADMIN_ID = '00000000-0000-0000-0000-000000000001';
const CANDIDAT_ID = '00000000-0000-0000-0000-000000000002';

const dossierUploads = path.join(process.cwd(), 'uploads');
const nomFichier = `test-validation-${process.pid}.pdf`;
const cheminPdf = path.join(dossierUploads, nomFichier);

let niveauId; let matiereId; let sourceId;

function requeteBrute(chemin, token, methode = 'GET', corps = null) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      if (corps !== null) headers['Content-Type'] = 'application/json';
      const req = http.request({ port, path: chemin, method: methode, headers }, (res) => {
        const morceaux = [];
        res.on('data', (m) => morceaux.push(m));
        res.on('end', () => { server.close(); resolve({ statut: res.statusCode, type: res.headers['content-type'], corps: Buffer.concat(morceaux) }); });
      });
      req.on('error', (e) => { server.close(); reject(e); });
      if (corps !== null) req.write(JSON.stringify(corps));
      req.end();
    });
  });
}

test.before(async () => {
  await viderTables(pool);
  fs.mkdirSync(dossierUploads, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'mixte.pdf'), cheminPdf);
  await pool.query(
    `INSERT INTO utilisateurs (id, nom_complet, email, mot_de_passe_hash, role, actif, email_verifie)
     VALUES ($1, 'Admin test', 'admin-validation@test.bf', 'hash', 'admin', TRUE, TRUE)`,
    [ADMIN_ID]
  );
  const bepc = await pool.query("SELECT id FROM niveaux WHERE code = 'BEPC'");
  niveauId = bepc.rows[0].id;
  const maths = await pool.query("SELECT id FROM matieres WHERE nom = 'Mathématiques' AND niveau_id = $1", [niveauId]);
  matiereId = maths.rows[0].id;
  const src = await pool.query(
    "INSERT INTO sources (type, nom_fichier, chemin_stockage, matiere_id) VALUES ('bibliotheque_fondateur', 'annales.pdf', $1, $2) RETURNING id",
    [cheminPdf, matiereId]
  );
  sourceId = src.rows[0].id;
});

test.after(async () => {
  try { fs.unlinkSync(cheminPdf); } catch { /* déjà supprimé */ }
  await pool.end();
});

test('la page source et le doublon probable sont enregistrés puis servis à la validation', async () => {
  const client = await pool.connect();
  let premiereId;
  try {
    await client.query('BEGIN');
    const options = { niveauId, matiereId, origine: 'import_ia', sourceId, modele: 'test', typeTraitement: 'import' };
    const base = { type_reponse: 'unique', reponse_correcte: 'B', explication: null, score_confiance: 0.9, difficulte: 'moyen', choix: { A: '1', B: '2' } };
    await enregistrerQuestions(client, [{ ...base, enonce: 'Quelle est la capitale administrative du Burkina Faso ?', page_source: 'p.1' }], options);
    const ex = await client.query('SELECT id FROM questions');
    premiereId = ex.rows[0].id;

    const suite = [{ ...base, enonce: 'Quelle est la capitale administrative du Burkina Fas0 ?', page_source: 'p.2' }];
    const { uniques, similaires } = await filtrerDoublons(client, suite, matiereId);
    assert.equal(similaires.length, 1);
    await enregistrerQuestions(client, uniques, options);
    await client.query('COMMIT');
  } finally { client.release(); }

  const res = await requeteBrute('/api/validation/file', genererToken({ id: ADMIN_ID, role: 'admin' }));
  assert.equal(res.statut, 200);
  const lignes = JSON.parse(res.corps.toString('utf8'));
  const proche = lignes.find((q) => q.enonce.includes('Fas0'));
  assert.equal(proche.page_source, 'p.2');
  assert.equal(proche.source_id, sourceId);
  assert.equal(proche.source_est_pdf, true);
  assert.equal(proche.doublon_probable_de, premiereId);
  assert.match(proche.doublon_enonce, /capitale administrative/);
  const premiere = lignes.find((q) => q.id === premiereId);
  assert.equal(premiere.page_source, 'p.1');
  assert.equal(premiere.doublon_probable_de, null);
});

test('une question sans corrigé reste en attente et doit être complétée avant validation', async () => {
  const client = await pool.connect();
  let questionId;
  try {
    await client.query('BEGIN');
    await enregistrerQuestions(client, [{
      enonce: 'Quelle est la capitale du Burkina Faso ?',
      choix: { A: 'Ouagadougou', B: 'Bobo-Dioulasso' },
      type_reponse: 'unique',
      reponse_correcte: null,
      explication: null,
      score_confiance: 0.8,
      difficulte: 'moyen',
    }], {
      niveauId,
      matiereId,
      origine: 'import_ia',
      sourceId,
      modele: 'test',
      typeTraitement: 'import',
    });
    const inserted = await client.query(
      "SELECT id FROM questions WHERE enonce = 'Quelle est la capitale du Burkina Faso ?'"
    );
    questionId = inserted.rows[0].id;
    await client.query('COMMIT');
  } finally { client.release(); }

  const admin = genererToken({ id: ADMIN_ID, role: 'admin' });
  await assert.rejects(
    pool.query("UPDATE questions SET statut='validee' WHERE id=$1", [questionId]),
    (erreur) => erreur.code === '23514'
  );
  const refusEnMasse = await requeteBrute(
    '/api/validation/valider-en-masse',
    admin,
    'POST',
    { ids: [questionId] }
  );
  assert.equal(refusEnMasse.statut, 400);
  assert.equal(JSON.parse(refusEnMasse.corps.toString('utf8')).sans_reponse, 1);

  const sansReponse = await requeteBrute(`/api/validation/${questionId}/valider`, admin, 'POST', {});
  assert.equal(sansReponse.statut, 400);
  assert.match(JSON.parse(sansReponse.corps.toString('utf8')).erreur, /réponse correcte/i);

  const modifiee = await requeteBrute(
    `/api/validation/${questionId}/modifier`,
    admin,
    'PATCH',
    { reponse_correcte: 'A' }
  );
  assert.equal(modifiee.statut, 200);
  assert.equal(JSON.parse(modifiee.corps.toString('utf8')).reponse_correcte, 'A');

  const validee = await requeteBrute(`/api/validation/${questionId}/valider`, admin, 'POST', {});
  assert.equal(validee.statut, 200);
  assert.equal(JSON.parse(validee.corps.toString('utf8')).statut, 'validee');
});

test('valide en une seule opération plusieurs questions sélectionnées', async () => {
  const client = await pool.connect();
  let ids;
  try {
    await client.query('BEGIN');
    const questions = ['Question générée en lot 1', 'Question générée en lot 2'].map((enonce) => ({
      enonce,
      choix: { A: 'Choix A', B: 'Choix B' },
      type_reponse: 'unique',
      reponse_correcte: 'A',
      explication: null,
      score_confiance: 0.95,
      difficulte: 'moyen',
    }));
    await enregistrerQuestions(client, questions, {
      niveauId,
      matiereId,
      origine: 'generation_ia',
      sourceId,
      modele: 'test',
      typeTraitement: 'generation',
    });
    const inserted = await client.query(
      "SELECT id FROM questions WHERE enonce LIKE 'Question générée en lot %' ORDER BY enonce"
    );
    ids = inserted.rows.map((row) => row.id);
    await client.query('COMMIT');
  } finally { client.release(); }

  const reponse = await requeteBrute(
    '/api/validation/valider-en-masse',
    genererToken({ id: ADMIN_ID, role: 'admin' }),
    'POST',
    { ids }
  );
  assert.equal(reponse.statut, 200);
  assert.equal(JSON.parse(reponse.corps.toString('utf8')).validees, 2);

  const statuts = await pool.query(
    'SELECT statut FROM questions WHERE id = ANY($1::uuid[])',
    [ids]
  );
  assert.deepEqual(statuts.rows.map((row) => row.statut), ['validee', 'validee']);
});

test('un import réussi persiste un statut et une progression terminés', async () => {
  const cheminTexte = path.join(dossierUploads, `test-import-${process.pid}.txt`);
  fs.writeFileSync(cheminTexte, [
    'Q: Quelle est la capitale du Burkina Faso ?',
    'A: Ouagadougou',
    'B: Bobo-Dioulasso',
    'R: A',
  ].join('\n'), 'utf8');

  try {
    const source = await pool.query(
      "INSERT INTO sources (type, nom_fichier, chemin_stockage, matiere_id) VALUES ('bibliotheque_fondateur', 'qcm.txt', $1, $2) RETURNING id",
      [cheminTexte, matiereId]
    );
    const resultat = await traiterSource(source.rows[0].id);
    assert.equal(resultat.ok, true);

    const statut = await pool.query(
      'SELECT statut_traitement, progression_pct, etape_traitement, message_traitement FROM sources WHERE id=$1',
      [source.rows[0].id]
    );
    assert.equal(statut.rows[0].statut_traitement, 'traite');
    assert.equal(Number(statut.rows[0].progression_pct), 100);
    assert.equal(statut.rows[0].etape_traitement, 'termine');
    assert.equal(statut.rows[0].message_traitement, 'Traitement terminé');
  } finally {
    try { fs.unlinkSync(cheminTexte); } catch { /* déjà supprimé */ }
  }
});

test('évite le double enregistrement quand une source est traitée simultanément', async () => {
  const cheminTexte = path.join(dossierUploads, `test-import-concurrent-${process.pid}.txt`);
  fs.writeFileSync(cheminTexte, [
    'Q: Quelle est la capitale du Burkina Faso pour le test concurrent ?',
    'A: Ouagadougou',
    'B: Bobo-Dioulasso',
    'R: A',
  ].join('\n'), 'utf8');

  try {
    const source = await pool.query(
      `INSERT INTO sources (type, nom_fichier, chemin_stockage, matiere_id)
       VALUES ('bibliotheque_fondateur', 'import-concurrent.txt', $1, $2) RETURNING id`,
      [cheminTexte, matiereId]
    );
    const [premier, second] = await Promise.all([
      traiterSource(source.rows[0].id),
      traiterSource(source.rows[0].id),
    ]);

    assert.equal(
      [premier, second].filter((resultat) => resultat.ok).length,
      1,
      JSON.stringify([premier, second])
    );
    assert.equal(
      [premier, second].filter((resultat) => resultat.statut === 409).length,
      1,
      JSON.stringify([premier, second])
    );
    const questions = await pool.query(
      'SELECT COUNT(*) FROM questions WHERE source_id = $1',
      [source.rows[0].id]
    );
    assert.equal(Number(questions.rows[0].count), premier.ok ? premier.nb : second.nb);
  } finally {
    try { fs.unlinkSync(cheminTexte); } catch { /* déjà supprimé */ }
  }
});

test('refuse la validation lorsque la réponse ne correspond pas aux choix', async () => {
  const { rows } = await pool.query(
    `INSERT INTO questions (niveau_id, matiere_id, type_question_id, enonce, choix, reponse_correcte, statut)
     SELECT $1, $2, id, 'QCM incohérent', '{"A":"1","B":"2"}', 'E', 'en_attente'
     FROM types_question WHERE code = 'qcm' RETURNING id`,
    [niveauId, matiereId]
  );
  const admin = genererToken({ id: ADMIN_ID, role: 'admin' });
  const url = `/api/validation/${rows[0].id}`;

  const refusal = await requeteBrute(`${url}/valider`, admin, 'POST', {});
  assert.equal(refusal.statut, 400);
  assert.match(JSON.parse(refusal.corps.toString('utf8')).erreur, /ne correspond pas aux choix/);

  const correction = await requeteBrute(
    `${url}/modifier`,
    admin,
    'PATCH',
    { reponse_correcte: 'a, b' }
  );
  assert.equal(correction.statut, 200);
  assert.equal(JSON.parse(correction.corps.toString('utf8')).type_reponse, 'multiple');

  const validation = await requeteBrute(`${url}/valider`, admin, 'POST', {});
  assert.equal(validation.statut, 200);
});

test('GET /sources/:id/page/:n renvoie la page du PDF en PNG, réservé aux admins', async () => {
  const admin = genererToken({ id: ADMIN_ID, role: 'admin' });
  const ok = await requeteBrute(`/api/sources/${sourceId}/page/1`, admin);
  assert.equal(ok.statut, 200);
  assert.equal(ok.type, 'image/png');
  assert.equal(ok.corps.subarray(1, 4).toString('latin1'), 'PNG');

  assert.equal((await requeteBrute(`/api/sources/${sourceId}/page/2`, admin)).statut, 200);
  assert.equal((await requeteBrute(`/api/sources/${sourceId}/page/99`, admin)).statut, 404);
  assert.equal((await requeteBrute(`/api/sources/${sourceId}/page/0`, admin)).statut, 400);
  assert.equal((await requeteBrute('/api/sources/pas-un-uuid/page/1', admin)).statut, 400);
  assert.equal((await requeteBrute(`/api/sources/${sourceId}/page/1`, genererToken({ id: CANDIDAT_ID, role: 'candidat' }))).statut, 403);
  assert.equal((await requeteBrute(`/api/sources/${sourceId}/page/1`)).statut, 401);
});

test('un fichier hors du dossier uploads n’est jamais lu', async () => {
  const hors = await pool.query(
    "INSERT INTO sources (type, nom_fichier, chemin_stockage, matiere_id) VALUES ('bibliotheque_fondateur', 'x.pdf', $1, $2) RETURNING id",
    [path.join(__dirname, 'fixtures', 'mixte.pdf'), matiereId]
  );
  const res = await requeteBrute(`/api/sources/${hors.rows[0].id}/page/1`, genererToken({ id: ADMIN_ID, role: 'admin' }));
  assert.equal(res.statut, 404);
});
