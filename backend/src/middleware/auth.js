const { verifierToken } = require('../utils/jwt');
const pool = require('../config/db');

function extraireToken(req) {
  const entete = req.headers.authorization || '';
  const [type, token] = entete.split(' ');
  return type === 'Bearer' ? token : null;
}

// Bloque la requête si aucun token valide n'est fourni.
// Attache req.user = { id, role, jti } en cas de succès.
// Si le token porte une session (jti), vérifie qu'elle est toujours
// active en base — permet la révocation (déconnexion, limite d'appareils).
async function authRequis(req, res, next) {
  const token = extraireToken(req);
  if (!token) {
    return res.status(401).json({ erreur: 'Authentification requise' });
  }

  let charge;
  try {
    charge = verifierToken(token);
  } catch (err) {
    return res.status(401).json({ erreur: 'Token invalide ou expiré' });
  }

  // Les jetons à usage unique (réinitialisation de mot de passe) ne sont
  // jamais acceptés comme jeton de session.
  if (charge.but) {
    return res.status(401).json({ erreur: 'Token invalide ou expiré' });
  }

  if (charge.jti) {
    try {
      const result = await pool.query('SELECT actif FROM sessions WHERE jti = $1', [charge.jti]);
      if (result.rows.length === 0 || !result.rows[0].actif) {
        return res.status(401).json({ erreur: 'Session expirée ou révoquée. Reconnecte-toi.' });
      }
    } catch (err) {
      console.error('Erreur de vérification de session :', err);
      return res.status(500).json({ erreur: 'Erreur serveur' });
    }
  }

  req.user = charge;
  next();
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
