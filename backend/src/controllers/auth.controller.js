const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const pool = require('../config/db');
const { genererToken, genererJti, genererTokenReinitialisation, verifierToken, empreinteMotDePasse } = require('../utils/jwt');
const { normaliserTelephoneBurkina } = require('../utils/burkina');
const { envoyerEmailReinitialisation, envoyerCodeVerification } = require('../services/email.service');

const NB_TOURS_HACHAGE = process.env.NODE_ENV === 'test' ? 4 : 12;
const SEUIL_ECHECS_CONNEXION = 5;
const DUREE_VERROUILLAGE_MINUTES = 15;
const DUREE_CODE_VERIFICATION_MINUTES = 10;
const MAX_ECHECS_CODE_VERIFICATION = 5; // au-delà, le code est invalidé : il faut en redemander un
const MAX_APPAREILS = 2; // nombre maximal de sessions (appareils) simultanées par compte

// Hachage bcrypt valide (de la chaîne "password"), utilisé uniquement pour
// uniformiser le temps de réponse quand l'email n'existe pas, afin de ne
// pas permettre l'énumération des comptes par mesure de timing.
const HACHAGE_FACTICE = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

// Petite liste noire de mots de passe triviaux, en complément des règles
// de robustesse (longueur + lettre + chiffre). Volontairement minimale :
// la longueur reste la meilleure défense.
const MOTS_DE_PASSE_COURANTS = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'password123',
  'motdepasse', 'motdepasse1', 'azertyuiop', 'qwerty123', '11111111', '00000000',
  'aaaaaaaa', 'succes123', 'concours123', 'admin12345',
]);

// Valide la robustesse d'un mot de passe. Renvoie null si valide, sinon
// un message d'erreur à afficher tel quel.
function validerMotDePasse(motDePasse) {
  if (typeof motDePasse !== 'string' || !motDePasse) {
    return 'Le mot de passe est requis.';
  }
  if (motDePasse.length < 8) {
    return 'Le mot de passe doit contenir au moins 8 caractères.';
  }
  // bcrypt ignore tout au-delà de 72 octets : on refuse plutôt que de tronquer en silence
  // (et on borne le coût de calcul d'une requête malveillante).
  if (Buffer.byteLength(motDePasse, 'utf8') > 72) {
    return 'Le mot de passe ne doit pas dépasser 72 caractères.';
  }
  if (!/[a-zA-Z]/.test(motDePasse) || !/[0-9]/.test(motDePasse)) {
    return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  }
  if (MOTS_DE_PASSE_COURANTS.has(motDePasse.toLowerCase())) {
    return 'Ce mot de passe est trop courant. Choisis-en un autre.';
  }
  return null;
}

// Génère un code de vérification email à 6 chiffres, stocké sous forme de
// hachage bcrypt (jamais en clair), valable quelques minutes.
async function genererCodeVerification() {
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = await bcrypt.hash(code, 4);
  return {
    code,
    codeHash,
    expiration: new Date(Date.now() + DUREE_CODE_VERIFICATION_MINUTES * 60 * 1000),
  };
}

// Crée une session (appareil) pour l'utilisateur et applique la limite
// MAX_APPAREILS : les sessions les plus anciennes au-delà de la limite sont
// désactivées (déconnexion forcée de l'appareil le plus ancien).
async function creerSession(utilisateurId, req) {
  const jti = genererJti();
  const actives = await pool.query(
    'SELECT jti FROM sessions WHERE utilisateur_id = $1 AND actif = TRUE ORDER BY cree_le ASC',
    [utilisateurId]
  );
  const enTrop = actives.rows.length - (MAX_APPAREILS - 1);
  for (const session of enTrop > 0 ? actives.rows.slice(0, enTrop) : []) {
    await pool.query('UPDATE sessions SET actif = FALSE WHERE jti = $1', [session.jti]);
  }
  const appareil = (req.headers['user-agent'] || '').slice(0, 255);
  await pool.query(
    'INSERT INTO sessions (utilisateur_id, jti, appareil) VALUES ($1, $2, $3)',
    [utilisateurId, jti, appareil]
  );
  return jti;
}

// POST /api/auth/inscription — toujours role='candidat'. Les comptes admin
// se créent uniquement via le script scripts/creer-admin.js, jamais via
// une route publique.
async function inscription(req, res) {
  try {
    const { nom_complet, email, mot_de_passe, telephone } = req.body;
    if (typeof nom_complet !== 'string' || typeof email !== 'string' || typeof mot_de_passe !== 'string' ||
        !nom_complet.trim() || !email.trim() || !mot_de_passe) {
      return res.status(400).json({ erreur: 'Champs obligatoires : nom_complet, email, mot_de_passe' });
    }
    const emailNormalise = email.trim().toLowerCase();
    const telephoneNormalise = telephone ? normaliserTelephoneBurkina(telephone) : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalise)) {
      return res.status(400).json({ erreur: 'Adresse email invalide' });
    }
    if (telephone && !telephoneNormalise) {
      return res.status(400).json({ erreur: 'Numéro de téléphone burkinabè invalide. Format attendu : +226XXXXXXXX' });
    }
    const erreurMotDePasse = validerMotDePasse(mot_de_passe);
    if (erreurMotDePasse) {
      return res.status(400).json({ erreur: erreurMotDePasse });
    }

    const existe = await pool.query('SELECT id FROM utilisateurs WHERE email = $1', [emailNormalise]);
    if (existe.rows.length > 0) {
      return res.status(409).json({ erreur: 'Un compte existe déjà avec cet email' });
    }

    const hash = await bcrypt.hash(mot_de_passe, NB_TOURS_HACHAGE);
    const { code, codeHash, expiration } = await genererCodeVerification();
    const result = await pool.query(
      `INSERT INTO utilisateurs (nom_complet, email, mot_de_passe_hash, telephone, role, code_verification, code_expire_le)
       VALUES ($1, $2, $3, $4, 'candidat', $5, $6)
       RETURNING id, nom_complet, email, role, date_creation, email_verifie`,
      [nom_complet.trim(), emailNormalise, hash, telephoneNormalise, codeHash, expiration]
    );

    const utilisateur = result.rows[0];
    await envoyerCodeVerification(emailNormalise, code);
    const jti = await creerSession(utilisateur.id, req);
    const token = genererToken(utilisateur, jti);
    res.status(201).json({ utilisateur, token });
  } catch (err) {
    console.error('Erreur lors de l\'inscription :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/auth/connexion
async function connexion(req, res) {
  try {
    const { email, mot_de_passe } = req.body;
    if (typeof email !== 'string' || typeof mot_de_passe !== 'string' || !email.trim() || !mot_de_passe) {
      return res.status(400).json({ erreur: 'Champs obligatoires : email, mot_de_passe' });
    }

    const result = await pool.query(
      'SELECT id, nom_complet, email, mot_de_passe_hash, role, actif, email_verifie, echecs_connexion, verrouille_jusqua FROM utilisateurs WHERE email = $1',
      [email.trim().toLowerCase()]
    );
    if (result.rows.length === 0) {
      await bcrypt.compare(mot_de_passe, HACHAGE_FACTICE);
      return res.status(401).json({ erreur: 'Email ou mot de passe incorrect' });
    }

    const utilisateur = result.rows[0];
    if (!utilisateur.actif) {
      return res.status(403).json({ erreur: 'Ce compte a été désactivé' });
    }
    if (utilisateur.verrouille_jusqua && new Date(utilisateur.verrouille_jusqua) > new Date()) {
      return res.status(423).json({ erreur: 'Compte temporairement verrouillé suite à trop de tentatives. Réessaie plus tard.' });
    }

    const motDePasseValide = await bcrypt.compare(mot_de_passe, utilisateur.mot_de_passe_hash);
    if (!motDePasseValide) {
      const echecs = (utilisateur.echecs_connexion || 0) + 1;
      if (echecs >= SEUIL_ECHECS_CONNEXION) {
        await pool.query(
          `UPDATE utilisateurs SET echecs_connexion = 0, verrouille_jusqua = now() + INTERVAL '${DUREE_VERROUILLAGE_MINUTES} minutes' WHERE id = $1`,
          [utilisateur.id]
        );
      } else {
        await pool.query('UPDATE utilisateurs SET echecs_connexion = $1 WHERE id = $2', [echecs, utilisateur.id]);
      }
      return res.status(401).json({ erreur: 'Email ou mot de passe incorrect' });
    }

    await pool.query(
      'UPDATE utilisateurs SET derniere_connexion = now(), echecs_connexion = 0, verrouille_jusqua = NULL WHERE id = $1',
      [utilisateur.id]
    );

    const jti = await creerSession(utilisateur.id, req);
    const token = genererToken(utilisateur, jti);
    delete utilisateur.mot_de_passe_hash;
    delete utilisateur.echecs_connexion;
    delete utilisateur.verrouille_jusqua;
    res.json({ utilisateur, token });
  } catch (err) {
    console.error('Erreur lors de la connexion :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// GET /api/auth/moi — profil de l'utilisateur connecté
async function profil(req, res) {
  try {
    const result = await pool.query(
      'SELECT id, nom_complet, email, telephone, role, date_creation, email_verifie FROM utilisateurs WHERE id = $1',
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Utilisateur introuvable' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la récupération du profil :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/auth/verifier-email — authentifié. Vérifie le code à 6 chiffres
// reçu par email et marque le compte comme vérifié.
async function verifierEmail(req, res) {
  try {
    const { code } = req.body;
    if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      return res.status(400).json({ erreur: 'Code de vérification invalide (6 chiffres attendus).' });
    }

    const result = await pool.query(
      'SELECT email_verifie, code_verification, code_expire_le, echecs_verification FROM utilisateurs WHERE id = $1',
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Utilisateur introuvable' });
    }

    const compte = result.rows[0];
    if (compte.email_verifie) {
      return res.json({ message: 'Email déjà vérifié.' });
    }
    if (!compte.code_verification || !compte.code_expire_le || new Date(compte.code_expire_le) < new Date()) {
      return res.status(400).json({ erreur: 'Code expiré. Demande un nouveau code.' });
    }

    const valide = await bcrypt.compare(code.trim(), compte.code_verification);
    if (!valide) {
      // Le limiteur par IP ne suffit pas (un code n'a que 1 million de valeurs) :
      // on compte aussi les échecs PAR COMPTE et on invalide le code au-delà du seuil.
      const echecs = (compte.echecs_verification || 0) + 1;
      if (echecs >= MAX_ECHECS_CODE_VERIFICATION) {
        await pool.query(
          'UPDATE utilisateurs SET code_verification = NULL, code_expire_le = NULL, echecs_verification = 0 WHERE id = $1',
          [req.user.id]
        );
        return res.status(400).json({ erreur: 'Trop d\'essais. Ce code est invalidé : demande un nouveau code.' });
      }
      await pool.query('UPDATE utilisateurs SET echecs_verification = $1 WHERE id = $2', [echecs, req.user.id]);
      return res.status(400).json({ erreur: 'Code incorrect.' });
    }

    await pool.query(
      'UPDATE utilisateurs SET email_verifie = TRUE, code_verification = NULL, code_expire_le = NULL, echecs_verification = 0 WHERE id = $1',
      [req.user.id]
    );
    res.json({ message: 'Email vérifié. Ton compte est maintenant complet.' });
  } catch (err) {
    console.error('Erreur lors de la vérification de l\'email :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/auth/renvoyer-code-verification — authentifié. Régénère et
// renvoie le code (limité par le rate limiter pour éviter le spam).
async function renvoyerCodeVerification(req, res) {
  try {
    const result = await pool.query('SELECT email, email_verifie FROM utilisateurs WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Utilisateur introuvable' });
    }
    if (result.rows[0].email_verifie) {
      return res.json({ message: 'Email déjà vérifié.' });
    }

    const { code, codeHash, expiration } = await genererCodeVerification();
    await pool.query(
      'UPDATE utilisateurs SET code_verification = $1, code_expire_le = $2, echecs_verification = 0 WHERE id = $3',
      [codeHash, expiration, req.user.id]
    );
    await envoyerCodeVerification(result.rows[0].email, code);
    res.json({ message: 'Un nouveau code vient d\'être envoyé.' });
  } catch (err) {
    console.error('Erreur lors du renvoi du code :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/auth/mot-de-passe-oublie — public. Génère un lien à usage
// unique (15 min) et l'envoie par email si un compte correspond. Réponse
// générique pour empêcher l'énumération des comptes.
async function motDePasseOublie(req, res) {
  try {
    const { email } = req.body;
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ erreur: 'Champ obligatoire : email' });
    }
    const emailNormalise = email.trim().toLowerCase();
    const result = await pool.query('SELECT id, mot_de_passe_hash FROM utilisateurs WHERE email = $1 AND actif = TRUE', [emailNormalise]);
    if (result.rows.length > 0) {
      const jeton = genererTokenReinitialisation(result.rows[0].id, result.rows[0].mot_de_passe_hash);
      const base = process.env.FRONTEND_URL || 'http://localhost:5173';
      await envoyerEmailReinitialisation(emailNormalise, `${base}/reinitialiser?jeton=${jeton}`);
    }
    res.json({ message: "Si un compte existe avec cet email, un lien de réinitialisation vient d'être envoyé." });
  } catch (err) {
    console.error('Erreur lors de la demande de réinitialisation :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/auth/reinitialiser-mot-de-passe — public. Vérifie le jeton puis
// enregistre le nouveau mot de passe.
async function reinitialiserMotDePasse(req, res) {
  try {
    const { jeton, nouveau_mot_de_passe } = req.body;
    if (!jeton || !nouveau_mot_de_passe) {
      return res.status(400).json({ erreur: 'Champs obligatoires : jeton, nouveau_mot_de_passe' });
    }

    let charge;
    try {
      charge = verifierToken(jeton);
    } catch {
      return res.status(400).json({ erreur: 'Lien de réinitialisation invalide ou expiré.' });
    }
    if (charge.but !== 'reinitialisation') {
      return res.status(400).json({ erreur: 'Lien de réinitialisation invalide ou expiré.' });
    }

    const erreurMotDePasse = validerMotDePasse(nouveau_mot_de_passe);
    if (erreurMotDePasse) {
      return res.status(400).json({ erreur: erreurMotDePasse });
    }

    // Le jeton doit correspondre au mot de passe ACTUEL : une fois utilisé (ou si le
    // mot de passe a changé entre-temps), le même lien ne fonctionne plus.
    const compte = await pool.query('SELECT mot_de_passe_hash, actif FROM utilisateurs WHERE id = $1', [charge.id]);
    if (compte.rows.length === 0 || !compte.rows[0].actif ||
        !charge.pv || charge.pv !== empreinteMotDePasse(compte.rows[0].mot_de_passe_hash)) {
      return res.status(400).json({ erreur: 'Lien de réinitialisation invalide ou expiré.' });
    }

    const hash = await bcrypt.hash(nouveau_mot_de_passe, NB_TOURS_HACHAGE);
    await pool.query(
      'UPDATE utilisateurs SET mot_de_passe_hash = $1, echecs_connexion = 0, verrouille_jusqua = NULL WHERE id = $2',
      [hash, charge.id]
    );
    // Quelqu'un qui avait volé la session ne doit pas rester connecté après une réinitialisation.
    await pool.query('UPDATE sessions SET actif = FALSE WHERE utilisateur_id = $1', [charge.id]);
    res.json({ message: 'Mot de passe réinitialisé. Tu peux maintenant te connecter.' });
  } catch (err) {
    console.error('Erreur lors de la réinitialisation :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/auth/changer-mot-de-passe — authentifié. Vérifie le mot de
// passe actuel puis enregistre le nouveau.
async function changerMotDePasse(req, res) {
  try {
    const { mot_de_passe_actuel, nouveau_mot_de_passe } = req.body;
    if (!mot_de_passe_actuel || !nouveau_mot_de_passe) {
      return res.status(400).json({ erreur: 'Champs obligatoires : mot_de_passe_actuel, nouveau_mot_de_passe' });
    }

    const result = await pool.query('SELECT mot_de_passe_hash FROM utilisateurs WHERE id = $1', [req.user.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Utilisateur introuvable' });
    }

    const valide = await bcrypt.compare(mot_de_passe_actuel, result.rows[0].mot_de_passe_hash);
    if (!valide) {
      return res.status(400).json({ erreur: 'Mot de passe actuel incorrect.' });
    }

    const erreurMotDePasse = validerMotDePasse(nouveau_mot_de_passe);
    if (erreurMotDePasse) {
      return res.status(400).json({ erreur: erreurMotDePasse });
    }

    const hash = await bcrypt.hash(nouveau_mot_de_passe, NB_TOURS_HACHAGE);
    await pool.query('UPDATE utilisateurs SET mot_de_passe_hash = $1 WHERE id = $2', [hash, req.user.id]);
    // Déconnecte tous les autres appareils : si le mot de passe a été changé parce
    // qu'il était compromis, les sessions de l'attaquant doivent tomber.
    await pool.query(
      'UPDATE sessions SET actif = FALSE WHERE utilisateur_id = $1 AND jti IS DISTINCT FROM $2',
      [req.user.id, req.user.jti || null]
    );
    res.json({ message: 'Mot de passe modifié. Les autres appareils ont été déconnectés.' });
  } catch (err) {
    console.error('Erreur lors du changement de mot de passe :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/auth/deconnexion — authentifié. Désactive la session courante.
async function deconnexion(req, res) {
  try {
    if (req.user && req.user.jti) {
      await pool.query('UPDATE sessions SET actif = FALSE WHERE jti = $1', [req.user.jti]);
    }
    res.json({ message: 'Déconnexion réussie.' });
  } catch (err) {
    console.error('Erreur lors de la déconnexion :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = {
  inscription, connexion, deconnexion, profil,
  verifierEmail, renvoyerCodeVerification,
  motDePasseOublie, reinitialiserMotDePasse, changerMotDePasse,
};
