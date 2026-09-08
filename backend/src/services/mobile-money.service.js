// Abstraction des passerelles Mobile Money (Orange, Moov, Telecel, Wave, Coris).
//
// Aucun opérateur n'est branché par défaut : initierPaiement() renvoie
// null tant que les identifiants d'un opérateur ne sont pas configurés
// (variables *_API_KEY / *_API_SECRET). Le contrôleur de paiement retombe
// alors sur la confirmation manuelle par un admin.

const PREFIXES = {
  orange_money: 'ORANGE_MONEY',
  moov_money: 'MOOV_MONEY',
  wave_money: 'WAVE_MONEY',
  telecel_money: 'TELECEL_MONEY',
  coris_money: 'CORIS_MONEY',
};

function operateurConfigure(moyen) {
  const prefixe = PREFIXES[moyen];
  if (!prefixe) return null;
  const cle = process.env[`${prefixe}_API_KEY`];
  const secret = process.env[`${prefixe}_API_SECRET`];
  if (cle && secret) return { prefixe, cle, secret };
  return null;
}

// Initie un paiement Mobile Money auprès de l'opérateur si configuré.
// Renvoie { reference_transaction } en cas d'acceptation, null sinon.
async function initierPaiement({ moyen, telephone, montant, reference }) {
  const config = operateurConfigure(moyen);
  if (!config) return null;

  // TODO(opérateur) : appeler l'API de collecte de l'opérateur (endpoint,
  // signature et format de réponse spécifiques à chaque fournisseur).
  // Exemple attendu :
  //   POST à l'endpoint de paiement de l'opérateur
  //   corps : { telephone, montant, reference }
  //   en-tête : Authorization / signature HMAC avec config.secret
  //   réponse : { statut: 'accepte', reference_transaction: '...' }
  return null;
}

module.exports = { initierPaiement };
