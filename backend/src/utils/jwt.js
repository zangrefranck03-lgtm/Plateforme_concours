const jwt = require('jsonwebtoken');

function genererToken(utilisateur) {
  return jwt.sign(
    { id: utilisateur.id, role: utilisateur.role },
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

module.exports = { genererToken, genererTokenReinitialisation, verifierToken };
