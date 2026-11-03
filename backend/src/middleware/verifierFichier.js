const fs = require('node:fs/promises');
const path = require('node:path');

// L'extension et le type MIME d'un upload sont déclarés par le CLIENT : ils ne
// prouvent rien. On lit donc les premiers octets du fichier et on vérifie qu'ils
// correspondent bien au format annoncé. Un fichier qui ment est supprimé.
const commence = (...octets) => (buf) => octets.every((o, i) => buf[i] === o);
const OLE = commence(0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1);
const ZIP = commence(0x50, 0x4B, 0x03, 0x04);
const estTexte = (buf) => !buf.includes(0); // un fichier texte ne contient jamais d'octet nul

const SIGNATURES = {
  '.pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  '.docx': ZIP,
  '.xlsx': ZIP,
  '.doc': OLE,
  '.xls': OLE,
  '.png': commence(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A),
  '.jpg': commence(0xFF, 0xD8, 0xFF),
  '.jpeg': commence(0xFF, 0xD8, 0xFF),
  '.webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
  '.tif': (b) => commence(0x49, 0x49, 0x2A, 0x00)(b) || commence(0x4D, 0x4D, 0x00, 0x2A)(b),
  '.tiff': (b) => commence(0x49, 0x49, 0x2A, 0x00)(b) || commence(0x4D, 0x4D, 0x00, 0x2A)(b),
  '.txt': estTexte, '.md': estTexte, '.csv': estTexte, '.json': estTexte,
};

async function signatureCorrespond(chemin, extension) {
  const verifier = SIGNATURES[extension];
  if (!verifier) return false;
  const fichier = await fs.open(chemin, 'r');
  try {
    const buffer = Buffer.alloc(8192);
    const { bytesRead } = await fichier.read(buffer, 0, buffer.length, 0);
    if (bytesRead === 0) return false; // fichier vide
    return verifier(buffer.subarray(0, bytesRead));
  } finally {
    await fichier.close();
  }
}

// À placer APRÈS multer : supprime le fichier et répond 400 si le contenu ne
// correspond pas à son extension.
async function verifierSignatureFichier(req, res, next) {
  if (!req.file) return next();
  try {
    const extension = path.extname(req.file.originalname || req.file.path).toLowerCase();
    if (await signatureCorrespond(req.file.path, extension)) return next();
    await fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ erreur: 'Le contenu du fichier ne correspond pas à son format déclaré (ou le fichier est vide).' });
  } catch (err) {
    await fs.unlink(req.file.path).catch(() => {});
    console.error('Vérification de fichier impossible :', err);
    return res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { verifierSignatureFichier, signatureCorrespond };
