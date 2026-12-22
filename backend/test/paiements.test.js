const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

const { configurerEnvironnementTest, nouveauPool, viderTables } = require('./db-test');
configurerEnvironnementTest();

const { app } = require('../src/server');
const db = require('../src/config/db');
const { genererToken } = require('../src/utils/jwt');

const pool = nouveauPool();

let paiementId, abonnementId, utilisateurId, tokenCandidat, tokenAdmin, preuvePaiementId, abonnementPreuveId;

// Recalcule la signature HMAC-SHA256 hexadécimale attendue par
// signatureValide() (paiements.controller.js) sur le corps brut.
function signer(corps) {
  return crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET).update(corps).digest('hex');
}

function requeteWebhook(corps, entetes = {}) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const req = http.request({
        port,
        path: '/api/paiements/webhook',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': corps.length, ...entetes },
      }, (res) => {
        let brut = '';
        res.setEncoding('utf8');
        res.on('data', (morceau) => { brut += morceau; });
        res.on('end', () => {
          server.close();
          let corpsJson = null;
          try { corpsJson = brut ? JSON.parse(brut) : null; } catch { corpsJson = brut; }
          resolve({ statut: res.statusCode, corps: corpsJson });
        });
      });
      req.on('error', (error) => { server.close(); reject(error); });
      req.end(corps);
    });
  });
}

function requeteApi(chemin, donnees, token, methode = 'POST') {
  const corps = methode === 'GET' ? Buffer.alloc(0) : Buffer.from(JSON.stringify(donnees));
  return new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const { port } = server.address();
      const req = http.request({
        port,
        path: chemin,
        method: methode,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': corps.length,
          Authorization: `Bearer ${token}`,
        },
      }, (res) => {
        let brut = '';
        res.setEncoding('utf8');
        res.on('data', (morceau) => { brut += morceau; });
        res.on('end', () => {
          server.close();
          resolve({ statut: res.statusCode, corps: brut ? JSON.parse(brut) : null });
        });
      });
      req.on('error', (error) => { server.close(); reject(error); });
      req.end(corps);
    });
  });
}

test.before(async () => {
  await viderTables(pool);
  // Prépare un paiement "en attente" rattaché à un abonnement : le webhook
  // valide doit pouvoir le faire passer à "reussi" et activer l'abonnement.
  const utilisateur = await pool.query(
    "INSERT INTO utilisateurs (nom_complet, email, mot_de_passe_hash) VALUES ('Acheteur', 'acheteur@test.bf', 'x') RETURNING id"
  );
  utilisateurId = utilisateur.rows[0].id;
  tokenCandidat = genererToken({ id: utilisateurId, role: 'candidat' });
  tokenAdmin = genererToken({ id: utilisateurId, role: 'admin' });
  const abonnement = await pool.query(
    `INSERT INTO abonnements (utilisateur_id, formule, montant, date_debut, date_fin, statut)
     VALUES ($1, 'mensuel', 2000, CURRENT_DATE, CURRENT_DATE + 30, 'expire') RETURNING id`,
    [utilisateurId]
  );
  abonnementId = abonnement.rows[0].id;
  const paiement = await pool.query(
    `INSERT INTO paiements (abonnement_id, montant, moyen_paiement, statut)
     VALUES ($1, 2000, 'orange_money', 'en_attente') RETURNING id`,
    [abonnementId]
  );
  paiementId = paiement.rows[0].id;
});

test.after(async () => {
  await db.end();
  await pool.end();
});

test('refuse un webhook dont la signature HMAC est invalide', async () => {
  const corps = Buffer.from(JSON.stringify({ paiement_id: paiementId, statut: 'reussi', montant: 2000 }));
  const r = await requeteWebhook(corps, { 'x-payment-signature': 'mauvaise-signature' });
  assert.equal(r.statut, 401);
});

test('accepte un webhook dont la signature HMAC est valide', async () => {
  const corps = Buffer.from(JSON.stringify({
    paiement_id: paiementId,
    statut: 'reussi',
    montant: 2000,
    reference_transaction: 'TX-1',
  }));
  const r = await requeteWebhook(corps, { 'x-payment-signature': signer(corps) });
  assert.equal(r.statut, 200);

  const paiement = await pool.query('SELECT statut FROM paiements WHERE id = $1', [paiementId]);
  assert.equal(paiement.rows[0].statut, 'reussi');
  const abonnement = await pool.query('SELECT statut FROM abonnements WHERE id = $1', [abonnementId]);
  assert.equal(abonnement.rows[0].statut, 'actif');
});

test('enregistre une preuve de paiement et conserve l’abonnement actif existant', async () => {
  const formuleInvalide = await requeteApi('/api/paiements/preuve', {
    formule: 'toString',
    moyen_paiement: 'wave_money',
    message: 'Confirmation paiement Wave reference WAVE-123456789',
  }, tokenCandidat);
  assert.equal(formuleInvalide.statut, 400);

  const messageNonTextuel = await requeteApi('/api/paiements/preuve', {
    formule: 'mensuel',
    moyen_paiement: 'wave_money',
    message: { texte: 'Confirmation paiement Wave reference WAVE-123456789' },
  }, tokenCandidat);
  assert.equal(messageNonTextuel.statut, 400);

  const invalide = await requeteApi('/api/paiements/preuve', {
    formule: 'mensuel',
    moyen_paiement: 'wave_money',
    message: 'trop court',
  }, tokenCandidat);
  assert.equal(invalide.statut, 400);

  const message = 'Confirmation paiement Wave reference WAVE-123456789';
  const resultat = await requeteApi('/api/paiements/preuve', {
    formule: 'trimestriel',
    moyen_paiement: 'wave_money',
    message,
  }, tokenCandidat);
  assert.equal(resultat.statut, 201);

  const demande = await pool.query(
    `SELECT p.id AS paiement_id, p.statut, p.message_preuve, a.id AS abonnement_id,
            a.formule, a.montant, a.statut AS abonnement_statut
     FROM paiements p JOIN abonnements a ON a.id = p.abonnement_id
     WHERE a.utilisateur_id = $1 AND p.message_preuve = $2`,
    [utilisateurId, message]
  );
  assert.equal(demande.rows.length, 1);
  preuvePaiementId = demande.rows[0].paiement_id;
  abonnementPreuveId = demande.rows[0].abonnement_id;
  assert.equal(demande.rows[0].statut, 'en_attente');
  assert.equal(demande.rows[0].formule, 'trimestriel');
  assert.equal(Number(demande.rows[0].montant), 5000);
  assert.equal(demande.rows[0].abonnement_statut, 'expire');

  const doublon = await requeteApi('/api/paiements/preuve', {
    formule: 'trimestriel',
    moyen_paiement: 'wave_money',
    message: `${message} - deuxième demande`,
  }, tokenCandidat);
  assert.equal(doublon.statut, 409);

  const statutAbonnement = await requeteApi('/api/abonnements/moi', {}, tokenCandidat, 'GET');
  assert.equal(statutAbonnement.statut, 200);
  assert.equal(statutAbonnement.corps.actif, true);
  assert.equal(statutAbonnement.corps.abonnement.id, abonnementId);
});

test('permet à un admin de rejeter une preuve en attente', async () => {
  const interdit = await requeteApi(`/api/paiements/${preuvePaiementId}/rejeter`, {}, tokenCandidat);
  assert.equal(interdit.statut, 403);

  const resultat = await requeteApi(`/api/paiements/${preuvePaiementId}/rejeter`, {}, tokenAdmin);
  assert.equal(resultat.statut, 200);

  const paiement = await pool.query('SELECT statut FROM paiements WHERE id = $1', [preuvePaiementId]);
  assert.equal(paiement.rows[0].statut, 'echoue');
  const abonnement = await pool.query('SELECT statut FROM abonnements WHERE id = $1', [abonnementPreuveId]);
  assert.equal(abonnement.rows[0].statut, 'expire');
});
