const MOYENS_PAIEMENT_BF = new Set([
  'orange_money',
  'moov_money',
  'wave_money',
  'telecel_money',
  'coris_money',
  'carte_bancaire',
]);

function normaliserTelephoneBurkina(telephone) {
  if (typeof telephone !== 'string') return null;

  const chiffres = telephone.replace(/\D/g, '');
  let local = chiffres;

  if (local.startsWith('00226')) local = local.slice(5);
  else if (local.startsWith('226')) local = local.slice(3);

  if (!/^\d{8}$/.test(local)) return null;
  return `+226${local}`;
}

function validerMoyenPaiement(moyen) {
  return MOYENS_PAIEMENT_BF.has(moyen);
}

module.exports = {
  MOYENS_PAIEMENT_BF,
  normaliserTelephoneBurkina,
  validerMoyenPaiement,
};
