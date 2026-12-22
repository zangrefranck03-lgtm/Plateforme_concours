const pool = require('../config/db');
const crypto = require('node:crypto');
const { normaliserTelephoneBurkina, validerMoyenPaiement } = require('../utils/burkina');
const { initierPaiement } = require('../services/mobile-money.service');

const MONTANTS_ABONNEMENT = Object.freeze({ mensuel: 2000, trimestriel: 5000, annuel: 18000 });

function signatureValide(payload, signature) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const attendu = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const fourni = Buffer.from(signature, 'utf8');
  const calcule = Buffer.from(attendu, 'utf8');
  return fourni.length === calcule.length && crypto.timingSafeEqual(fourni, calcule);
}

// -----------------------------------------------------------------------
// Paiement Mobile Money : l'appel à l'opérateur passe par
// services/mobile-money.service.js (pluggable). Tant qu'aucun opérateur
// n'est configuré, le paiement est simplement enregistré 'en_attente' et
// confirmé manuellement par un admin. Le webhook public
// (POST /api/paiements/webhook) est déjà en place pour la confirmation
// opérateur signée.
// -----------------------------------------------------------------------

// POST /api/paiements  { abonnement_id, moyen_paiement, telephone_paiement? }
async function creerPaiement(req, res) {
  try {
    const { abonnement_id, moyen_paiement, telephone_paiement } = req.body;
    if (!abonnement_id || !moyen_paiement) {
      return res.status(400).json({ erreur: 'Champs obligatoires : abonnement_id, moyen_paiement' });
    }
    if (!validerMoyenPaiement(moyen_paiement)) {
      return res.status(400).json({ erreur: 'Moyen de paiement non pris en charge au Burkina Faso' });
    }

    const paiementMobile = moyen_paiement !== 'carte_bancaire';
    const telephoneNormalise = paiementMobile ? normaliserTelephoneBurkina(telephone_paiement) : null;
    if (paiementMobile && !telephoneNormalise) {
      return res.status(400).json({ erreur: 'Numéro Mobile Money burkinabè requis. Format attendu : +226XXXXXXXX' });
    }

    // Vérifie que l'abonnement appartient bien au candidat connecté
    const abo = await pool.query(
      'SELECT id, montant, utilisateur_id FROM abonnements WHERE id = $1',
      [abonnement_id]
    );
    if (abo.rows.length === 0) {
      return res.status(404).json({ erreur: 'Abonnement introuvable' });
    }
    if (abo.rows[0].utilisateur_id !== req.user.id) {
      return res.status(403).json({ erreur: 'Cet abonnement ne vous appartient pas' });
    }

    // Tente l'opérateur si configuré ; sinon confirmation manuelle.
    const resultatOperateur = paiementMobile
      ? await initierPaiement({
          moyen: moyen_paiement,
          telephone: telephoneNormalise,
          montant: abo.rows[0].montant,
          reference: `SC-${Date.now()}`,
        })
      : null;

    const result = await pool.query(
      `INSERT INTO paiements (abonnement_id, montant, moyen_paiement, telephone_paiement, reference_transaction, statut)
       VALUES ($1, $2, $3, $4, $5, 'en_attente') RETURNING *`,
      [abonnement_id, abo.rows[0].montant, moyen_paiement, telephoneNormalise, resultatOperateur?.reference_transaction || null]
    );

    const noteSansPasserelle = "Paiement enregistré en attente. Aucune passerelle Mobile Money n'est encore branchée — confirmation manuelle nécessaire pour le moment.";
    const notePasseePourTraitement = "Paiement transmis à la passerelle Mobile Money — en attente de confirmation.";

    res.status(201).json({
      paiement: result.rows[0],
      note: resultatOperateur ? notePasseePourTraitement : noteSansPasserelle,
    });
  } catch (err) {
    console.error('Erreur lors de la création du paiement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/paiements/:id/confirmer — ADMIN UNIQUEMENT pour l'instant.
// À terme, remplacé par un webhook opérateur authentifié par signature.
// Active l'abonnement associé si le paiement est confirmé.
async function confirmerPaiement(req, res) {
  let client;
  let transactionActive = false;
  try {
    client = await pool.connect();
    const { id } = req.params;
    const { reference_transaction } = req.body;

    await client.query('BEGIN');
    transactionActive = true;

    const paiement = await client.query(
      `SELECT p.*, a.formule, a.utilisateur_id
       FROM paiements p JOIN abonnements a ON a.id = p.abonnement_id
       WHERE p.id = $1 FOR UPDATE`,
      [id]
    );
    if (paiement.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(404).json({ erreur: 'Paiement introuvable' });
    }
    if (paiement.rows[0].statut !== 'en_attente') {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(409).json({ erreur: `Paiement déjà au statut '${paiement.rows[0].statut}'` });
    }

    await client.query(
      `UPDATE paiements SET statut = 'reussi', reference_transaction = $1 WHERE id = $2`,
      [reference_transaction || null, id]
    );

    const dureeJours = { mensuel: 30, trimestriel: 90, annuel: 365 }[paiement.rows[0].formule];
    await client.query(
      `UPDATE abonnements SET statut = 'actif', date_debut = CURRENT_DATE,
              date_fin = CURRENT_DATE + $1 * INTERVAL '1 day'
       WHERE id = $2`,
      [dureeJours, paiement.rows[0].abonnement_id]
    );

    await client.query('COMMIT');
    transactionActive = false;
    res.json({ message: 'Paiement confirmé, abonnement activé' });
  } catch (err) {
    if (client && transactionActive) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Erreur lors de la confirmation du paiement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    if (client) client.release();
  }
}

// POST /api/paiements/preuve { formule, moyen_paiement, message }
// Le candidat a déjà payé : on enregistre sa preuve, un admin la vérifie.
async function soumettrePreuve(req, res) {
  const { formule, moyen_paiement, message: messageBrut } = req.body || {};
  const formuleValide = Object.prototype.hasOwnProperty.call(MONTANTS_ABONNEMENT, formule);
  const montant = formuleValide ? MONTANTS_ABONNEMENT[formule] : null;
  if (!montant || !['orange_money', 'wave_money'].includes(moyen_paiement)) {
    return res.status(400).json({ erreur: 'Formule ou moyen de paiement invalide' });
  }
  if (typeof messageBrut !== 'string') {
    return res.status(400).json({ erreur: 'Le message de confirmation doit être du texte.' });
  }
  const message = messageBrut.replace(/\s+/g, ' ').trim();
  if (message.length < 20 || message.length > 1000) {
    return res.status(400).json({ erreur: 'Colle le message de confirmation complet reçu après le paiement.' });
  }
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    // Verrou par utilisateur : évite deux demandes simultanées
    await client.query('SELECT id FROM utilisateurs WHERE id = $1 FOR UPDATE', [req.user.id]);
    const attente = await client.query(
      `SELECT 1 FROM paiements p JOIN abonnements a ON a.id = p.abonnement_id
       WHERE a.utilisateur_id = $1 AND p.statut = 'en_attente' AND p.message_preuve IS NOT NULL`,
      [req.user.id]
    );
    if (attente.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ erreur: 'Une demande est déjà en cours de vérification.' });
    }
    const abo = await client.query(
      `INSERT INTO abonnements (utilisateur_id, formule, montant, date_debut, date_fin, statut)
       VALUES ($1, $2, $3, CURRENT_DATE, CURRENT_DATE, 'expire') RETURNING id`,
      [req.user.id, formule, montant]
    );
    await client.query(
      `INSERT INTO paiements (abonnement_id, montant, moyen_paiement, message_preuve, statut)
       VALUES ($1, $2, $3, $4, 'en_attente')`,
      [abo.rows[0].id, montant, moyen_paiement, message]
    );
    await client.query('COMMIT');
    res.status(201).json({ message: 'Demande envoyée. Ton accès premium sera activé après vérification.' });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') return res.status(409).json({ erreur: 'Ce message de paiement a déjà été utilisé.' });
    console.error('Erreur preuve de paiement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    if (client) client.release();
  }
}

// POST /api/paiements/:id/rejeter — admin
async function rejeterPaiement(req, res) {
  try {
    const r = await pool.query(
      "UPDATE paiements SET statut = 'echoue' WHERE id = $1 AND statut = 'en_attente' RETURNING id",
      [req.params.id]
    );
    if (!r.rows.length) return res.status(409).json({ erreur: 'Paiement déjà traité' });
    res.json({ message: 'Paiement rejeté' });
  } catch (err) {
    console.error('Erreur rejet paiement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/paiements — vue admin
async function listerPaiements(req, res) {
  try {
    const { statut } = req.query;
    const params = [];
    let sql = `
      SELECT p.*, u.nom_complet, u.email, u.telephone
      FROM paiements p
      JOIN abonnements a ON a.id = p.abonnement_id
      JOIN utilisateurs u ON u.id = a.utilisateur_id
    `;
    if (statut) {
      params.push(statut);
      sql += ` WHERE p.statut = $1`;
    }
    sql += ' ORDER BY p.date_paiement DESC';
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des paiements :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

async function traiterWebhook(req, res) {
  if (!Buffer.isBuffer(req.body) || !signatureValide(req.body, req.get('x-payment-signature'))) {
    return res.status(401).json({ erreur: 'Signature de paiement invalide' });
  }

  let evenement;
  try {
    evenement = JSON.parse(req.body.toString('utf8'));
  } catch (error) {
    return res.status(400).json({ erreur: 'Payload de paiement invalide' });
  }

  const { paiement_id, statut, montant, reference_transaction } = evenement;
  if (!paiement_id || !['reussi', 'echoue'].includes(statut)) {
    return res.status(400).json({ erreur: 'Evenement de paiement incomplet' });
  }

  let client;
  let transactionActive = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionActive = true;
    const paiement = await client.query(
      `SELECT p.*, a.formule FROM paiements p
       JOIN abonnements a ON a.id = p.abonnement_id
       WHERE p.id = $1 FOR UPDATE`,
      [paiement_id]
    );
    if (paiement.rows.length === 0) {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(404).json({ erreur: 'Paiement introuvable' });
    }
    const actuel = paiement.rows[0];
    if (actuel.statut !== 'en_attente') {
      await client.query('COMMIT');
      transactionActive = false;
      return res.json({ message: 'Evenement deja traite' });
    }
    if (statut === 'reussi' && Number(montant) !== Number(actuel.montant)) {
      await client.query('ROLLBACK');
      transactionActive = false;
      return res.status(400).json({ erreur: 'Montant de paiement incoherent' });
    }

    await client.query(
      `UPDATE paiements SET statut = $1, reference_transaction = $2 WHERE id = $3`,
      [statut, reference_transaction || null, paiement_id]
    );
    if (statut === 'reussi') {
      const dureeJours = { mensuel: 30, trimestriel: 90, annuel: 365 }[actuel.formule];
      await client.query(
        `UPDATE abonnements SET statut = 'actif', date_debut = CURRENT_DATE,
                date_fin = CURRENT_DATE + $1 * INTERVAL '1 day'
         WHERE id = $2`,
        [dureeJours, actuel.abonnement_id]
      );
    }
    await client.query('COMMIT');
    transactionActive = false;
    return res.json({ message: 'Evenement de paiement traite' });
  } catch (error) {
    if (client && transactionActive) {
      await client.query('ROLLBACK').catch(() => {});
    }
    console.error('Erreur webhook paiement :', error);
    return res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    if (client) client.release();
  }
}

module.exports = { soumettrePreuve, rejeterPaiement, creerPaiement, confirmerPaiement, listerPaiements, traiterWebhook };
