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

function verifierConfiguration() {
  const required = ['DATABASE_URL', 'JWT_SECRET'];
  const missing = required.filter((name) => !process.env[name]);

  if (missing.length > 0) {
    throw new Error(`Configuration manquante : ${missing.join(', ')}. Copiez backend/.env.example vers backend/.env.`);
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
app.use(helmet());
app.use(cors({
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
