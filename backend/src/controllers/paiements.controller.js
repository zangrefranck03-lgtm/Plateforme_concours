const pool = require('../config/db');
const crypto = require('node:crypto');

function signatureValide(payload, signature) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const attendu = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const fourni = Buffer.from(signature, 'utf8');
  const calcule = Buffer.from(attendu, 'utf8');
  return fourni.length === calcule.length && crypto.timingSafeEqual(fourni, calcule);
}

// -----------------------------------------------------------------------
// IMPORTANT : aucun fournisseur Mobile Money (Orange/Moov/MTN) n'est
// branché ici — vous n'avez pas encore d'identifiants API sandbox.
// Ces routes gèrent uniquement l'ENREGISTREMENT d'une tentative de
// paiement et sa CONFIRMATION manuelle (par un admin, en attendant un
// vrai webhook). Quand vous aurez les identifiants d'un opérateur, il
// faudra :
//   1. Appeler leur API de paiement dans creerPaiement (au lieu de juste
//      insérer un statut 'en_attente')
//   2. Remplacer confirmerPaiement par un webhook public qui reçoit la
//      confirmation de l'opérateur et vérifie sa signature
// -----------------------------------------------------------------------

// POST /api/paiements  { abonnement_id, moyen_paiement }
async function creerPaiement(req, res) {
  try {
    const { abonnement_id, moyen_paiement } = req.body;
    if (!abonnement_id || !moyen_paiement) {
      return res.status(400).json({ erreur: 'Champs obligatoires : abonnement_id, moyen_paiement' });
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

    const result = await pool.query(
      `INSERT INTO paiements (abonnement_id, montant, moyen_paiement, statut)
       VALUES ($1, $2, $3, 'en_attente') RETURNING *`,
      [abonnement_id, abo.rows[0].montant, moyen_paiement]
    );
    res.status(201).json({
      paiement: result.rows[0],
      note: 'Paiement enregistré en attente. Aucune passerelle Mobile Money n\'est encore branchée — confirmation manuelle nécessaire pour le moment.',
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
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { reference_transaction } = req.body;

    await client.query('BEGIN');

    const paiement = await client.query(
      `SELECT p.*, a.formule, a.utilisateur_id
       FROM paiements p JOIN abonnements a ON a.id = p.abonnement_id
       WHERE p.id = $1 FOR UPDATE`,
      [id]
    );
    if (paiement.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erreur: 'Paiement introuvable' });
    }
    if (paiement.rows[0].statut !== 'en_attente') {
      await client.query('ROLLBACK');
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
    res.json({ message: 'Paiement confirmé, abonnement activé' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Erreur lors de la confirmation du paiement :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    client.release();
  }
}

// GET /api/paiements — vue admin
async function listerPaiements(req, res) {
  try {
    const { statut } = req.query;
    const params = [];
    let sql = `
      SELECT p.*, u.nom_complet, u.email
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

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const paiement = await client.query(
      `SELECT p.*, a.formule FROM paiements p
       JOIN abonnements a ON a.id = p.abonnement_id
       WHERE p.id = $1 FOR UPDATE`,
      [paiement_id]
    );
    if (paiement.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erreur: 'Paiement introuvable' });
    }
    const actuel = paiement.rows[0];
    if (actuel.statut !== 'en_attente') {
      await client.query('COMMIT');
      return res.json({ message: 'Evenement deja traite' });
    }
    if (statut === 'reussi' && Number(montant) !== Number(actuel.montant)) {
      await client.query('ROLLBACK');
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
    return res.json({ message: 'Evenement de paiement traite' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Erreur webhook paiement :', error);
    return res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    client.release();
  }
}

module.exports = { creerPaiement, confirmerPaiement, listerPaiements, traiterWebhook };
