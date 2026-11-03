// Tests des correctifs de sécurité et d'OCR. Chaque test verrouille un défaut
// réellement constaté lors de l'audit.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const db = require('../src/config/db');
const { genererToken, genererJti, genererTokenReinitialisation, verifierToken } = require('../src/utils/jwt');
const { authOptionnelle } = require('../src/middleware/auth');
const { signatureCorrespond } = require('../src/middleware/verifierFichier');

const pool = nouveauPool();
let portTest = 4601;

function requete(chemin, { method = 'GET', corps, token } = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(portTest++, '127.0.0.1', () => {
      const body = corps === undefined ? undefined : JSON.stringify(corps);
      const headers = {};
      if (body) { headers['Content-Type'] = 'application/json'; headers['Content-Length'] = Buffer.byteLength(body); }
      if (token) headers.Authorization = `Bearer ${token}`;
      const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: chemin, method, headers }, (res) => {
        let brut = '';
        res.setEncoding('utf8');
        res.on('data', (m) => { brut += m; });
        res.on('end', () => {
          server.close();
          let json = null;
          try { json = brut ? JSON.parse(brut) : null; } catch { json = brut; }
          resolve({ statut: res.statusCode, corps: json });
        });
      });
      req.on('error', (e) => { server.close(); reject(e); });
      req.end(body);
    });
    server.on('error', reject);
  });
}

let compteur = 0;
// Crée un compte + une session réels et renvoie { id, jti, token }.
async function creerCompte({ role = 'candidat', actif = true } = {}) {
  compteur += 1;
  const r = await pool.query(
    `INSERT INTO utilisateurs (nom_complet, email, mot_de_passe_hash, role, actif, email_verifie)
     VALUES ('Test', $1, '$2a$04$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ0123', $2, $3, TRUE) RETURNING id`,
    [`dur${compteur}@test.bf`, role, actif]
  );
  const id = r.rows[0].id;
  const jti = genererJti();
  await pool.query('INSERT INTO sessions (utilisateur_id, jti) VALUES ($1, $2)', [id, jti]);
  return { id, jti, token: genererToken({ id, role }, jti) };
}

test.before(async () => { await viderTables(pool); });
test.after(async () => { await db.end(); await pool.end(); });

// ----- Authentification -----------------------------------------------------

test('refuse un jeton sans session hors environnement de test (non révocable)', async () => {
  const { id } = await creerCompte({ role: 'admin' });
  const sansSession = genererToken({ id, role: 'admin' }); // pas de jti
  const ancien = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.equal((await requete('/api/auth/moi', { token: sansSession })).statut, 401);
  } finally { process.env.NODE_ENV = ancien; }
});

test('désactiver un compte coupe l\'accès immédiatement', async () => {
  const c = await creerCompte();
  assert.equal((await requete('/api/auth/moi', { token: c.token })).statut, 200);
  await pool.query('UPDATE utilisateurs SET actif = FALSE WHERE id = $1', [c.id]);
  assert.equal((await requete('/api/auth/moi', { token: c.token })).statut, 403);
});

test('le rôle est relu en base : un admin rétrogradé perd l\'accès tout de suite', async () => {
  const c = await creerCompte({ role: 'admin' });
  assert.equal((await requete('/api/admin/stats', { token: c.token })).statut, 200);
  await pool.query("UPDATE utilisateurs SET role = 'candidat' WHERE id = $1", [c.id]);
  assert.equal((await requete('/api/admin/stats', { token: c.token })).statut, 403);
});

test('un jeton signé avec un autre algorithme (HS512, none) est refusé', () => {
  const hs512 = jwt.sign({ id: 'x', role: 'admin', jti: 'y' }, process.env.JWT_SECRET, { algorithm: 'HS512' });
  assert.throws(() => verifierToken(hs512));
  const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from('{"id":"x","role":"admin"}').toString('base64url')}.`;
  assert.throws(() => verifierToken(none));
});

test('authOptionnelle n\'accorde aucun privilège à une session révoquée', async () => {
  const c = await creerCompte({ role: 'admin' });
  await pool.query('UPDATE sessions SET actif = FALSE WHERE jti = $1', [c.jti]);
  const req = { headers: { authorization: `Bearer ${c.token}` } };
  await authOptionnelle(req, {}, () => {});
  assert.equal(req.user, undefined);
});

test('un jeton de réinitialisation est à usage unique et coupe les sessions existantes', async () => {
  const c = await creerCompte();
  const { rows } = await pool.query('SELECT mot_de_passe_hash FROM utilisateurs WHERE id = $1', [c.id]);
  const jeton = genererTokenReinitialisation(c.id, rows[0].mot_de_passe_hash);

  const premier = await requete('/api/auth/reinitialiser-mot-de-passe', { method: 'POST', corps: { jeton, nouveau_mot_de_passe: 'NouveauMdp2026' } });
  assert.equal(premier.statut, 200);
  const rejeu = await requete('/api/auth/reinitialiser-mot-de-passe', { method: 'POST', corps: { jeton, nouveau_mot_de_passe: 'AutreMdp2026x' } });
  assert.equal(rejeu.statut, 400, 'le même lien ne doit pas fonctionner deux fois');
  assert.equal((await requete('/api/auth/moi', { token: c.token })).statut, 401, 'les sessions existantes doivent tomber');
});

test('un jeton de réinitialisation sans empreinte du mot de passe est refusé', async () => {
  const c = await creerCompte();
  const ancien = genererTokenReinitialisation(c.id); // forme historique : pas de lien au mot de passe
  const r = await requete('/api/auth/reinitialiser-mot-de-passe', { method: 'POST', corps: { jeton: ancien, nouveau_mot_de_passe: 'NouveauMdp2026' } });
  assert.equal(r.statut, 400);
});

test('changer son mot de passe déconnecte les autres appareils mais pas l\'appareil courant', async () => {
  const a = await creerCompte();
  const jtiB = genererJti();
  await pool.query('INSERT INTO sessions (utilisateur_id, jti) VALUES ($1, $2)', [a.id, jtiB]);
  const tokenB = genererToken({ id: a.id, role: 'candidat' }, jtiB);
  const hash = require('bcryptjs').hashSync('AncienMdp2026', 4);
  await pool.query('UPDATE utilisateurs SET mot_de_passe_hash = $1 WHERE id = $2', [hash, a.id]);

  const r = await requete('/api/auth/changer-mot-de-passe', { method: 'POST', token: a.token, corps: { mot_de_passe_actuel: 'AncienMdp2026', nouveau_mot_de_passe: 'NouveauMdp2026' } });
  assert.equal(r.statut, 200);
  assert.equal((await requete('/api/auth/moi', { token: a.token })).statut, 200);
  assert.equal((await requete('/api/auth/moi', { token: tokenB })).statut, 401);
});

test('refuse un mot de passe de plus de 72 octets (limite de bcrypt)', async () => {
  const r = await requete('/api/auth/inscription', { method: 'POST', corps: { nom_complet: 'Long', email: 'long@test.bf', mot_de_passe: `a1${'x'.repeat(80)}` } });
  assert.equal(r.statut, 400);
});

test('le code de vérification e-mail est invalidé après 5 essais ratés', async () => {
  const r = await requete('/api/auth/inscription', { method: 'POST', corps: { nom_complet: 'Code', email: 'code@test.bf', mot_de_passe: 'MotDePasse2026' } });
  assert.equal(r.statut, 201);
  let derniere;
  for (let i = 0; i < 5; i += 1) {
    derniere = await requete('/api/auth/verifier-email', { method: 'POST', token: r.corps.token, corps: { code: '000000' } });
  }
  assert.equal(derniere.statut, 400);
  assert.match(derniere.corps.erreur, /invalid/i);
  const { rows } = await pool.query("SELECT code_verification FROM utilisateurs WHERE email = 'code@test.bf'");
  assert.equal(rows[0].code_verification, null);
});

test('« mot de passe oublié » est limité par adresse e-mail (anti mail-bombing)', async () => {
  const statuts = [];
  for (let i = 0; i < 4; i += 1) {
    statuts.push((await requete('/api/auth/mot-de-passe-oublie', { method: 'POST', corps: { email: 'victime@test.bf' } })).statut);
  }
  assert.deepEqual(statuts.slice(0, 3), [200, 200, 200]);
  assert.equal(statuts[3], 429);
});

// ----- En-têtes -----------------------------------------------------------------

test('les réponses d\'API ne sont pas mises en cache et n\'exposent pas de Referer', async () => {
  const server = app.listen(portTest++, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const entetes = await new Promise((resolve, reject) => {
    http.get({ hostname: '127.0.0.1', port: server.address().port, path: '/api/health' }, (res) => { res.resume(); resolve(res.headers); }).on('error', reject);
  });
  server.close();
  assert.equal(entetes['cache-control'], 'no-store');
  assert.equal(entetes['referrer-policy'], 'no-referrer');
  assert.match(entetes['content-security-policy'], /default-src 'none'/);
  assert.match(entetes['content-security-policy'], /frame-ancestors 'none'/);
});

// ----- Uploads ------------------------------------------------------------------

test('le contrôle de signature rejette un faux PDF, un fichier vide et un texte binaire', async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'sig-'));
  const ecrire = (nom, contenu) => { const p = path.join(dossier, nom); fs.writeFileSync(p, contenu); return p; };
  assert.equal(await signatureCorrespond(ecrire('vrai.pdf', '%PDF-1.7\n...'), '.pdf'), true);
  assert.equal(await signatureCorrespond(ecrire('faux.pdf', '<?php system($_GET["c"]); ?>'), '.pdf'), false);
  assert.equal(await signatureCorrespond(ecrire('vide.pdf', ''), '.pdf'), false);
  assert.equal(await signatureCorrespond(ecrire('faux.txt', Buffer.from([0x4d, 0x5a, 0x00, 0x03])), '.txt'), false);
  assert.equal(await signatureCorrespond(ecrire('ok.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), '.png'), true);
  assert.equal(await signatureCorrespond(ecrire('x.exe', 'MZ'), '.exe'), false);
});

// ----- OCR / extraction -----------------------------------------------------------

// Modèles OCR officiels, installés comme dépendances npm (verrouillées par hash).
const langueDisponible = ['fra', 'eng'].every((l) => {
  try { require.resolve(`@tesseract.js-data/${l}/package.json`); return true; } catch { return false; }
});

test('le prétraitement redresse, met à l\'échelle et renvoie une image PNG en niveaux de gris', async () => {
  const sharp = require('sharp');
  const { preparerImage } = require('../src/services/ocr.service');
  const source = await sharp({ create: { width: 900, height: 500, channels: 3, background: '#f0f0f0' } }).jpeg().toBuffer();
  const r = await preparerImage(source);
  assert.equal(r.pretraitee, true);
  const meta = await sharp(r.image).metadata();
  assert.equal(meta.format, 'png');
  assert.ok(meta.width >= 2000, 'les petites images sont agrandies');
});

test('le prétraitement ne plante jamais : entrée illisible = entrée renvoyée telle quelle', async () => {
  const { preparerImage } = require('../src/services/ocr.service');
  const r = await preparerImage(Buffer.from('ce nest pas une image'));
  assert.equal(r.pretraitee, false);
});

test('PDF mixte : la page scannée est lue par OCR, sans perdre ni dupliquer les pages texte',
  { skip: langueDisponible ? false : 'paquets @tesseract.js-data/fra et eng absents (npm install)', timeout: 120000 },
  async () => {
    const ancien = { p: process.env.OCR_PROVIDER, l: process.env.OCR_LANGS, d: process.env.OCR_LANG_PATH };
    process.env.OCR_PROVIDER = 'tesseract'; process.env.OCR_LANGS = 'fra+eng'; delete process.env.OCR_LANG_PATH;
    try {
      const { extrairePdf } = require('../src/services/extraction.service');
      const r = await extrairePdf(path.join(__dirname, 'fixtures', 'mixte.pdf'));
      assert.ok(r.texte, r.erreur);
      assert.match(r.texte, /\[Page 1\]/);
      assert.match(r.texte, /\[Page 2\]/);
      assert.match(r.texte, /Burkina/i, 'le contenu de la page scannée doit être présent');
      assert.equal((r.texte.match(/PAGE UN - ligne 1 /g) || []).length, 1, 'pas de doublon de la page texte');
    } finally {
      for (const [cle, val] of [['OCR_PROVIDER', ancien.p], ['OCR_LANGS', ancien.l], ['OCR_LANG_PATH', ancien.d]]) {
        if (val === undefined) delete process.env[cle]; else process.env[cle] = val;
      }
    }
  });

test('sans OCR configuré, un PDF mixte signale les pages non lues au lieu de les perdre en silence', async () => {
  const ancien = process.env.OCR_PROVIDER;
  delete process.env.OCR_PROVIDER;
  try {
    const { extrairePdf } = require('../src/services/extraction.service');
    const r = await extrairePdf(path.join(__dirname, 'fixtures', 'mixte.pdf'));
    assert.ok(r.texte);
    assert.ok(r.avertissements.some((a) => /OCR non configuré/.test(a) && /2/.test(a)), JSON.stringify(r.avertissements));
  } finally { if (ancien !== undefined) process.env.OCR_PROVIDER = ancien; }
});
