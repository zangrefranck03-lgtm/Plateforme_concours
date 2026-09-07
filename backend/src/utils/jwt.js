const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

// Identifiant unique de session (claim "jti" du JWT). Chaque connexion
// crée une nouvelle session, ce qui permet de limiter le nombre
// d'appareils simultanés et de révoquer une session à la déconnexion.
function genererJti() {
  return crypto.randomBytes(32).toString('hex');
}

function genererToken(utilisateur, jti) {
  return jwt.sign(
    { id: utilisateur.id, role: utilisateur.role, jti },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRATION || '30d' }
  );
}

// Jeton de réinitialisation de mot de passe : à usage unique, courte durée
// de vie, marqué "reinitialisation" pour ne jamais être accepté comme
// jeton de session.
function genererTokenReinitialisation(id) {
  return jwt.sign(
    { id, but: 'reinitialisation' },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );
}

function verifierToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

module.exports = { genererToken, genererJti, genererTokenReinitialisation, verifierToken };
