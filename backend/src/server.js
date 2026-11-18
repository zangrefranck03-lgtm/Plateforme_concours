require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pool = require('./config/db');
const apiRoutes = require('./routes');
const { limiteurGlobal } = require('./middleware/rateLimit');
const { traiterWebhook } = require('./controllers/paiements.controller');

const app = express();
const PORT = process.env.PORT || 3000;
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
if (process.env.NODE_ENV !== 'production') {
  for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
    if (!allowedOrigins.includes(origin)) allowedOrigins.push(origin);
  }
}

// Nombre de proxys de confiance devant l'API (Render = 1). SANS cela, derrière un
// proxy, tous les visiteurs partagent l'adresse IP du proxy : le limiteur de débit
// les compte comme une seule personne (quelques utilisateurs suffisent à bloquer
// tout le monde) et les anti brute-force deviennent inopérants. À l'inverse, une
// valeur trop large permet de falsifier X-Forwarded-For : on reste donc explicite.
const hopsProxy = /^\d+$/.test(process.env.TRUST_PROXY || '') ? Number(process.env.TRUST_PROXY) : 0;
app.set('trust proxy', hopsProxy);

function verifierConfiguration() {
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  const missing = required.filter((name) => !process.env[name]);

  if (missing.length > 0) {
    throw new Error(`Configuration manquante : ${missing.join(', ')}. Copiez backend/.env.example vers backend/.env.`);
  }

  if (process.env.NODE_ENV === 'production') {
    if (!process.env.CORS_ORIGIN) {
      throw new Error('CORS_ORIGIN obligatoire en production (URL exacte du frontend).');
    }
    if (hopsProxy === 0) {
      console.warn('⚠️  TRUST_PROXY non défini en production : si l\'API est derrière un proxy (Render, etc.), définissez TRUST_PROXY=1.');
    }
  }

  // Refuse en bloc les secrets faibles ou encore à leur valeur d'exemple :
  // un JWT_SECRET prévisible permettrait de forger des jetons de session.
  const secretFaible = /change_moi|replace_me|secret|exemple|example/i;
  if (process.env.JWT_SECRET.length < 32 || secretFaible.test(process.env.JWT_SECRET)) {
    throw new Error('JWT_SECRET trop faible : génère une valeur d\'au moins 32 caractères aléatoires (node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))").');
  }
  if (process.env.PAYMENT_WEBHOOK_SECRET &&
      (process.env.PAYMENT_WEBHOOK_SECRET.length < 32 || secretFaible.test(process.env.PAYMENT_WEBHOOK_SECRET))) {
    throw new Error('PAYMENT_WEBHOOK_SECRET trop faible : utilise au moins 32 caractères aléatoires.');
  }
}

// Le parseur "simple" (module querystring de Node) évite la surface
// d'attaque du parseur étendu "qs" sur les query strings. Nos routes ne
// consomment que des paramètres plats (niveau_id, matiere_id...).
app.set('query parser', 'simple');
// Cette API ne sert que du JSON : on interdit tout (CSP « none »), l'incorporation
// dans un cadre, et on n'envoie jamais d'adresse de provenance (Referer).
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] },
  },
  referrerPolicy: { policy: 'no-referrer' },
  hsts: { maxAge: 63072000, includeSubDomains: true },
}));
// Réponses d'API (profil, jetons, paiements) : jamais mises en cache par un navigateur ou un proxy.
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use(cors({
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    const error = new Error('Origine CORS non autorisee');
    error.status = 403;
    return callback(error);
  }
}));

// Le webhook doit recevoir le corps brut pour vérifier la signature HMAC.
// Il est donc déclaré avant les parseurs JSON/urlencoded globaux.
app.post('/api/paiements/webhook', express.raw({ type: 'application/json', limit: '100kb' }), traiterWebhook);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/api', limiteurGlobal);

// Vérifie que la connexion à PostgreSQL fonctionne avant de démarrer.
// Message volontairement générique pour ne pas exposer de détails internes.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ statut: 'ok', base_de_donnees: 'connectee' });
  } catch (err) {
    console.error('Erreur de connexion à la base de données :', err);
    res.status(500).json({ statut: 'erreur' });
  }
});
app.use('/api', apiRoutes);

app.use((err, req, res, next) => {
  console.error(err.stack || err);
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' || err.message?.includes('Format de fichier') ? 400 : 500);
  res.status(status).json({
    erreur: status === 400 || status === 403 ? err.message : 'Erreur interne du serveur'
  });
});

function demarrer() {
  try {
    verifierConfiguration();
    return app.listen(PORT, () => {
      console.log(`Serveur démarré sur http://localhost:${PORT}`);
      console.log(`Test de connexion : http://localhost:${PORT}/api/health`);
      console.log(`Test de données   : http://localhost:${PORT}/api/niveaux`);
    });
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exitCode = 1;
    return null;
  }
}

if (require.main === module) demarrer();

module.exports = { app, demarrer };
