const express = require('express');
const multer = require('multer');
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');
const router = express.Router();
const { listerSources, creerSource, modifierSource, pageSource } = require('../controllers/sources.controller');
const { authRequis, adminRequis } = require('../middleware/auth');
const { traiter, statutSource } = require('../controllers/import.controller');
const { verifierSignatureFichier } = require('../middleware/verifierFichier');
const dossierUploads = path.join(process.cwd(), 'uploads');

let erreurStockage = null;
try {
  fs.mkdirSync(dossierUploads, { recursive: true });
} catch (err) {
  erreurStockage = err;
  console.error('Dossier uploads indisponible :', err.message);
}

// Les fichiers sont écrits directement sur disque par Multer : un gros PDF
// n'est donc pas conservé en mémoire pendant son transfert. La limite reste
// configurable pour s'adapter au stockage disponible sur l'environnement.
const maxMoConfigure = Number(process.env.UPLOAD_MAX_MO || 500);
const MAX_MO = Number.isFinite(maxMoConfigure) && maxMoConfigure > 0 ? maxMoConfigure : 500;

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      if (erreurStockage) return callback(erreurStockage);
      return callback(null, dossierUploads);
    },
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${crypto.randomUUID()}${extension}`);
    }
  }),
  limits: { fileSize: MAX_MO * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extensionsAutorisees = new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.md', '.json', '.csv']);
    const mimesAutorises = new Set([
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'text/csv',
      'application/csv',
      'text/markdown',
      'application/json',
    ]);
    const extension = path.extname(file.originalname).toLowerCase();
    if (!extensionsAutorisees.has(extension)) {
      return callback(new Error('Format de fichier non autorisé. Formats acceptés : PDF, Word, Excel, TXT, Markdown, JSON et CSV.'));
    }
    if (!mimesAutorises.has(file.mimetype)) {
      return callback(new Error('Format de fichier non autorisé (type MIME non reconnu).'));
    }
    return callback(null, true);
  }
});

router.use(authRequis, adminRequis);

router.get('/', listerSources);
router.post('/', creerSource);
router.post('/upload', upload.single('fichier'), verifierSignatureFichier, creerSource);
router.post('/:id/traiter', traiter);
router.get('/:id/statut', statutSource);
router.get('/:id/page/:numero', pageSource);
router.patch('/:id', modifierSource);

// Erreurs d'upload (fichier trop lourd, format refusé) en réponse propre.
router.use((err, req, res, next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ erreur: `Fichier trop volumineux. Taille maximale autorisée : ${MAX_MO} Mo.` });
  }
  if (err) {
    return res.status(400).json({ erreur: err.message || 'Fichier invalide.' });
  }
  next();
});

module.exports = router;
