const express = require('express');
const multer = require('multer');
const path = require('node:path');
const crypto = require('node:crypto');
const fs = require('node:fs');
const router = express.Router();
const { listerSources, creerSource, modifierSource } = require('../controllers/sources.controller');
const { authRequis, adminRequis } = require('../middleware/auth');
const { traiter } = require('../controllers/import.controller');
const dossierUploads = path.join(process.cwd(), 'uploads');

fs.mkdirSync(dossierUploads, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: dossierUploads,
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${crypto.randomUUID()}${extension}`);
    }
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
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
router.post('/upload', upload.single('fichier'), creerSource);
router.post('/:id/traiter', traiter);
router.patch('/:id', modifierSource);

module.exports = router;
