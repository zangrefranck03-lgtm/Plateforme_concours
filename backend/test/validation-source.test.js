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

const pool = nouveauPool();
const ADMIN_ID = '00000000-0000-0000-0000-000000000001';
const CANDIDAT_ID = '00000000-0000-0000-0000-000000000002';

const dossierUploads = path.join(process.cwd(), 'uploads');
const nomFichier = `test-validation-${process.pid}.pdf`;
const cheminPdf = path.join(dossierUploads, nomFichier);

let niveauId; let matiereId; let sourceId;

function requeteBrute(chemin, token) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const req = http.request({ port, path: chemin, method: 'GET', headers }, (res) => {
        const morceaux = [];
        res.on('data', (m) => morceaux.push(m));
        res.on('end', () => { server.close(); resolve({ statut: res.statusCode, type: res.headers['content-type'], corps: Buffer.concat(morceaux) }); });
      });
      req.on('error', (e) => { server.close(); reject(e); });
      req.end();
    });
  });
}

test.before(async () => {
  await viderTables(pool);
  fs.mkdirSync(dossierUploads, { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'fixtures', 'mixte.pdf'), cheminPdf);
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
