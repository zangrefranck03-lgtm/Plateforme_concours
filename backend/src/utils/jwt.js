const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

// Algorithme imposé à la signature ET à la vérification : on n'accepte jamais
// celui que le jeton prétend utiliser (attaques « alg: none » / confusion).
const ALGORITHME = 'HS256';

// Identifiant unique de session (claim "jti" du JWT). Chaque connexion
// crée une nouvelle session, ce qui permet de limiter le nombre
// d'appareils simultanés et de révoquer une session à la déconnexion.
function genererJti() {
  return crypto.randomBytes(32).toString('hex');
}

function genererToken(utilisateur, jti) {
  // Les comptes administrateur ont une session plus courte : un jeton admin
  // volé reste exploitable beaucoup moins longtemps.
  const expiration = utilisateur.role === 'admin'
    ? (process.env.JWT_EXPIRATION_ADMIN || '12h')
    : (process.env.JWT_EXPIRATION || '30d');
  return jwt.sign(
    { id: utilisateur.id, role: utilisateur.role, jti },
    process.env.JWT_SECRET,
    { expiresIn: expiration, algorithm: ALGORITHME }
  );
}

// Empreinte courte du hash de mot de passe actuel. Elle est gravée dans le jeton
// de réinitialisation : dès que le mot de passe change, l'empreinte ne
// correspond plus et le lien devient inutilisable → usage unique effectif.
function empreinteMotDePasse(hash) {
  return crypto.createHash('sha256').update(String(hash || '')).digest('hex').slice(0, 24);
}

// Jeton de réinitialisation de mot de passe : courte durée de vie, lié au mot
// de passe courant (usage unique), marqué "reinitialisation" pour ne jamais
// être accepté comme jeton de session.
function genererTokenReinitialisation(id, hashMotDePasse) {
  return jwt.sign(
    { id, but: 'reinitialisation', pv: empreinteMotDePasse(hashMotDePasse) },
    process.env.JWT_SECRET,
    { expiresIn: '15m', algorithm: ALGORITHME }
  );
}

function verifierToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, { algorithms: [ALGORITHME] });
}

module.exports = {
  genererToken, genererJti, genererTokenReinitialisation, verifierToken, empreinteMotDePasse,
};
