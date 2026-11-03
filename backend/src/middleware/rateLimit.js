const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');

// Anti brute-force sur la connexion : 15 tentatives / 15 min par IP.
// Le message reste générique — ne jamais indiquer si c'est l'email ou le
// mot de passe qui a échoué, ni si le compte existe.
const limiteurConnexion = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { erreur: 'Trop de tentatives de connexion. Réessaie dans quelques minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Anti-spam sur l'inscription : 10 comptes / heure par IP.
const limiteurInscription = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { erreur: 'Trop de comptes créés depuis cette adresse. Réessaie plus tard.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Limite générale sur toute l'API, filet de sécurité contre les abus /
// bugs client qui spammeraient des requêtes (300 req / 15 min / IP).
const limiteurGlobal = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

// Anti brute-force sur le code de vérification email : 10 essais / 15 min.
const limiteurVerification = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { erreur: 'Trop de tentatives de vérification. Réessaie dans quelques minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Anti-spam sur le renvoi du code de vérification : 3 renvois / heure.
const limiteurRenvoiCode = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  message: { erreur: 'Trop de renvois de code. Réessaie plus tard.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Anti « mail-bombing » : sans cela, n'importe qui peut inonder la boîte d'une
// victime de liens de réinitialisation. On limite PAR ADRESSE E-MAIL visée (3 / heure),
// quelle que soit l'IP — un attaquant qui change d'IP est quand même bloqué.
const limiteurMotDePasseOublie = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 3,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : '';
    return email ? `mdp:${email}` : ipKeyGenerator(req.ip);
  },
  message: { message: "Si un compte existe avec cet email, un lien de réinitialisation vient d'être envoyé." },
  standardHeaders: true,
  legacyHeaders: false,
});

module.exports = { limiteurMotDePasseOublie, limiteurConnexion, limiteurInscription, limiteurGlobal, limiteurVerification, limiteurRenvoiCode };
