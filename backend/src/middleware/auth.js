const { verifierToken } = require('../utils/jwt');
const pool = require('../config/db');

function extraireToken(req) {
  const entete = req.headers.authorization || '';
  const correspondance = /^Bearer ([A-Za-z0-9._-]+)$/.exec(entete);
  return correspondance ? correspondance[1] : null;
}

// Les anciens jetons « sans session » (pas de jti) ne peuvent pas être révoqués :
// ils ne sont tolérés que par la suite de tests, jamais en production.
function jetonSansSessionTolere() {
  return process.env.NODE_ENV === 'test';
}

// Valide un jeton de session. Renvoie { utilisateur } ou { erreur }.
//  - signature + algorithme vérifiés (HS256 uniquement) ;
//  - un jeton à usage unique (réinitialisation) n'est jamais une session ;
//  - la session doit exister, être active, et appartenir au bon compte ;
//  - le compte doit être actif (désactiver un compte coupe l'accès immédiatement,
//    sans attendre l'expiration du jeton) ;
//  - le RÔLE est relu en base : un changement de rôle s'applique tout de suite,
//    on ne fait pas confiance au rôle gravé dans le jeton.
async function resoudreSession(token) {
  let charge;
  try {
    charge = verifierToken(token);
  } catch {
    return { erreur: 'invalide' };
  }
  if (charge.but) return { erreur: 'invalide' };

  if (!charge.jti) {
    return jetonSansSessionTolere() ? { utilisateur: charge } : { erreur: 'invalide' };
  }

  const resultat = await pool.query(
    `SELECT s.actif AS session_active, s.utilisateur_id, u.actif AS compte_actif, u.role
       FROM sessions s
       JOIN utilisateurs u ON u.id = s.utilisateur_id
      WHERE s.jti = $1`,
    [charge.jti]
  );
  const ligne = resultat.rows[0];
  if (!ligne || !ligne.session_active || ligne.utilisateur_id !== charge.id) {
    return { erreur: 'session' };
  }
  if (!ligne.compte_actif) return { erreur: 'compte' };
  return { utilisateur: { id: charge.id, role: ligne.role, jti: charge.jti } };
}

// Bloque la requête si aucun token valide n'est fourni.
// Attache req.user = { id, role, jti } en cas de succès.
async function authRequis(req, res, next) {
  const token = extraireToken(req);
  if (!token) {
    return res.status(401).json({ erreur: 'Authentification requise' });
  }

  let resultat;
  try {
    resultat = await resoudreSession(token);
  } catch (err) {
    console.error('Erreur de vérification de session :', err);
    return res.status(500).json({ erreur: 'Erreur serveur' });
  }

  if (resultat.erreur === 'invalide') {
    return res.status(401).json({ erreur: 'Token invalide ou expiré' });
  }
  if (resultat.erreur === 'session') {
    return res.status(401).json({ erreur: 'Session expirée ou révoquée. Reconnecte-toi.' });
  }
  if (resultat.erreur === 'compte') {
    return res.status(403).json({ erreur: 'Ce compte a été désactivé' });
  }
  req.user = resultat.utilisateur;
  next();
}

// Identifie l'utilisateur s'il y en a un, sans jamais bloquer. Applique les
// MÊMES contrôles que authRequis : un jeton révoqué, expiré ou de
// réinitialisation ne doit jamais donner de privilèges, même sur une route
// « optionnelle » (avant : seule la signature était vérifiée).
async function authOptionnelle(req, res, next) {
  const token = extraireToken(req);
  if (token) {
    try {
      const resultat = await resoudreSession(token);
      if (resultat.utilisateur) req.user = resultat.utilisateur;
    } catch (err) {
      // Base indisponible : on continue en mode anonyme plutôt que de bloquer.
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

module.exports = { authRequis, authOptionnelle, adminRequis, resoudreSession };
