require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const pool = require('./config/db');
const apiRoutes = require('./routes');
const { limiteurGlobal } = require('./middleware/rateLimit');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use('/api', limiteurGlobal);

// Vérifie que la connexion à PostgreSQL fonctionne avant de démarrer.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ statut: 'ok', base_de_donnees: 'connectee' });
  } catch (err) {
    res.status(500).json({ statut: 'erreur', message: err.message });
  }
});

app.use('/api', apiRoutes);

app.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`);
  console.log(`Test de connexion : http://localhost:${PORT}/api/health`);
  console.log(`Test de données   : http://localhost:${PORT}/api/niveaux`);
});
