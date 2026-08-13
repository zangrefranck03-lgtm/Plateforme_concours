const { verifierToken } = require('../utils/jwt');

function extraireToken(req) {
  const entete = req.headers.authorization || '';
  const [type, token] = entete.split(' ');
  return type === 'Bearer' ? token : null;
}

// Bloque la requête si aucun token valide n'est fourni.
// Attache req.user = { id, role } en cas de succès.
function authRequis(req, res, next) {
  const token = extraireToken(req);
  if (!token) {
    return res.status(401).json({ erreur: 'Authentification requise' });
  }
  try {
    req.user = verifierToken(token);
    next();
  } catch (err) {
    return res.status(401).json({ erreur: 'Token invalide ou expiré' });
  }
}

// Décode le token s'il est présent, mais ne bloque jamais la requête.
// Utile pour les routes dont le comportement varie selon le rôle
// (ex: un admin voit plus de champs qu'un visiteur anonyme).
function authOptionnelle(req, res, next) {
  const token = extraireToken(req);
  if (token) {
    try {
      req.user = verifierToken(token);
    } catch (err) {
      // Token présent mais invalide : on continue sans utilisateur plutôt
      // que de bloquer, la route reste accessible en mode "anonyme".
    }
  }
  next();
}

// À utiliser après authRequis : bloque si l'utilisateur n'est pas admin.
function adminRequis(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ erreur: 'Accès réservé aux administrateurs' });
  }
  next();
}

module.exports = { authRequis, authOptionnelle, adminRequis };
