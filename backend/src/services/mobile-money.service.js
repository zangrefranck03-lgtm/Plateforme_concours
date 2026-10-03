// Abstraction des passerelles Mobile Money (Orange, Moov, Telecel, Wave, Coris).
//
// En production Burkina Faso, le moyen réel fonctionnel le plus courant est
// Orange Money. Chaque opérateur doit fournir ses propres credentials dans
// le fichier backend/.env ; sans eux, l'application conserve le mode de
// confirmation manuelle pour éviter une transaction fictive.

const PREFIXES = {
  orange_money: 'ORANGE_MONEY',
  moov_money: 'MOOV_MONEY',
  wave_money: 'WAVE_MONEY',
  telecel_money: 'TELECEL_MONEY',
  coris_money: 'CORIS_MONEY',
};

function normaliserBaseUrl(url) {
  return String(url || '').trim().replace(/\/$/, '');
}

function operateurConfigure(moyen) {
  const prefixe = PREFIXES[moyen];
  if (!prefixe) return null;

  const baseUrl = normaliserBaseUrl(process.env[`${prefixe}_BASE_URL`] || process.env[`${prefixe}_API_URL`]);
  const cle = process.env[`${prefixe}_API_KEY`] || process.env[`${prefixe}_CLIENT_ID`];
  const secret = process.env[`${prefixe}_API_SECRET`] || process.env[`${prefixe}_CLIENT_SECRET`];
  const partnerCode = process.env[`${prefixe}_PARTNER_CODE`] || process.env[`${prefixe}_PARTNER_ID`];

  if (!baseUrl || !cle || !secret) return null;
  return { prefixe, baseUrl, cle, secret, partnerCode };
}

async function requestJson(url, options = {}) {
  const timeoutMs = Number(process.env.PAYMENT_HTTP_TIMEOUT_MS || 15000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number.isFinite(timeoutMs) ? Math.max(1000, timeoutMs) : 15000);
  let response;
  try {
    response = await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Délai dépassé lors de l’appel à la passerelle Mobile Money');
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message = payload && (payload.message || payload.error || payload.detail || payload.erreur || JSON.stringify(payload));
    throw new Error(message || `Erreur fournisseur (${response.status})`);
  }

  return payload;
}

async function initierPaiement({ moyen, telephone, montant, reference }) {
  const config = operateurConfigure(moyen);
  if (!config) return null;

  const tokenUrl = `${config.baseUrl}/oauth/token`;
  const tokenBody = new URLSearchParams({
    grant_type: 'client_credentials',
  }).toString();

  const token = await requestJson(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Authorization': `Basic ${Buffer.from(`${config.cle}:${config.secret}`).toString('base64')}`,
    },
    body: tokenBody,
  });

  const accessToken = token.access_token || token.token || token.accessToken;
  if (!accessToken) {
    throw new Error('Token OAuth introuvable pour la passerelle Mobile Money');
  }

  const payload = {
    telephone,
    msisdn: telephone,
    montant: Number(montant),
    devise: 'XOF',
    reference: String(reference || `PAY-${Date.now()}`),
    contexte: 'abonnement',
  };

  const response = await requestJson(`${config.baseUrl}/api/payments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${accessToken}`,
      ...(config.partnerCode ? { 'X-Partner-Code': config.partnerCode } : {}),
    },
    body: JSON.stringify(payload),
  });

  const referenceTransaction = response.transactionId || response.transaction_id || response.reference_transaction || response.id || response.reference || payload.reference;
  const status = response.status || response.state || response.statut || 'accepted';

  return {
    reference_transaction: referenceTransaction,
    status,
  };
}

module.exports = { initierPaiement };
