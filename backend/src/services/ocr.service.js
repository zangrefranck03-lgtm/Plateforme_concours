// Service d'OCR pluggable pour les documents scannés (section 18 du cahier
// des charges : « Service d'OCR dédié, appelé par lot lors de l'import »).
//
// Le moteur Tesseract est le bon point d'entrée pour un usage local
// performant : il accepte plusieurs langues (français + anglais) et un mode
// de segmentation adapté aux documents pédagogiques, sans dépendre d'un
// fournisseur externe.

function parseLangues() {
  const raw = (process.env.OCR_LANGS || 'fra+eng').trim();
  if (!raw) return ['fra', 'eng'];
  const langues = raw
    .split(/[+\s,]+/)
    .map((langue) => langue.trim().toLowerCase())
    .filter(Boolean);
  return langues.length ? langues : ['fra', 'eng'];
}

function fournisseurConfigure() {
  const fournisseur = (process.env.OCR_PROVIDER || '').trim().toLowerCase();
  if (fournisseur === 'tesseract') {
    const langues = parseLangues();
    const psm = Number(process.env.OCR_PSM || 6);
    return {
      fournisseur: 'tesseract',
      langues,
      psm: Number.isFinite(psm) && psm > 0 ? psm : 6,
    };
  }
  if (fournisseur === 'google' && process.env.GOOGLE_VISION_API_KEY) {
    return { fournisseur: 'google' };
  }
  return null;
}

async function preparerImage(image) {
  const sharp = (() => {
    try { return require('sharp'); } catch { return null; }
  })();
  if (!sharp) return { image, pretraitee: false };

  try {
    const resultat = await sharp(image)
      .rotate()
      .resize({ width: 2400, withoutEnlargement: false })
      .grayscale()
      .normalize()
      .png()
      .toBuffer();
    return { image: resultat, pretraitee: true };
  } catch {
    return { image, pretraitee: false };
  }
}

async function ocriser(chemin) {
  const config = fournisseurConfigure();
  if (!config) return null;

  if (config.fournisseur === 'tesseract') {
    let worker;
    try {
      worker = await creerWorkerOcr(config);
      return await reconnaitreAvecWorker(worker, chemin);
    } catch (err) {
      console.error('Erreur OCR tesseract :', err);
      return null;
    } finally {
      if (worker && typeof worker.terminate === 'function') {
        await worker.terminate().catch(() => {});
      }
    }
  }

  // fournisseur === 'google' : brancher Google Vision (ou équivalent) ici,
  // en appelant son API par lot. Non implémenté faute de clé.
  return null;
}

async function creerWorkerOcr(config = fournisseurConfigure()) {
  if (!config || config.fournisseur !== 'tesseract') return null;
  const { createWorker } = require('tesseract.js');
  const worker = await createWorker(config.langues.join('+'));
  if (typeof worker.setParameters === 'function') {
    await worker.setParameters({ tessedit_pageseg_mode: String(config.psm) });
  }
  return worker;
}

async function reconnaitreAvecWorker(worker, entree) {
  const { data } = await worker.recognize(entree);
  const texte = (data?.text || '').replace(/\r/g, '').trim();
  return texte || null;
}

module.exports = {
  ocriser,
  fournisseurConfigure,
  parseLangues,
  preparerImage,
  creerWorkerOcr,
  reconnaitreAvecWorker,
};
