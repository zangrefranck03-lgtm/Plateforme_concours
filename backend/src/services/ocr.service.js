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
    // Mode 6 (bloc uniforme) conservé : mesuré sur des scans photographiés, les
    // modes 3 et 4 perdent du texte (jusqu'à 30 % de mots-clés en moins) tout
    // en affichant une confiance moyenne plus haute, car ils écartent les
    // passages difficiles au lieu de les lire.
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
  let worker;
  try {
    worker = await createWorker(config.langues.join('+'));
  } catch (err) {
    const langues = config.langues.join(', ');
    const message = String(err?.message || err);
    throw new Error(
      `Modèles OCR absents ou inaccessibles (${langues}). ` +
      `Installez-les avec « npm install @tesseract.js-data/fra @tesseract.js-data/eng » ` +
      `ou configurez un fournisseur OCR distant. Détail : ${message}`
    );
  }
  if (typeof worker.setParameters === 'function') {
    await worker.setParameters({ tessedit_pageseg_mode: String(config.psm) });
  }
  return worker;
}

// Reconnaît une page et renvoie aussi la confiance moyenne de Tesseract
// (0-100, null si le moteur ne la fournit pas) pour repérer les lectures douteuses.
async function reconnaitrePageAvecWorker(worker, entree) {
  const { data } = await worker.recognize(entree);
  const texte = (data?.text || '').replace(/\r/g, '').trim();
  const confiance = Number.isFinite(data?.confidence) ? Math.round(data.confidence * 10) / 10 : null;
  return { texte: texte || null, confiance };
}

async function reconnaitreAvecWorker(worker, entree) {
  return (await reconnaitrePageAvecWorker(worker, entree)).texte;
}

module.exports = {
  ocriser,
  fournisseurConfigure,
  parseLangues,
  preparerImage,
  creerWorkerOcr,
  reconnaitreAvecWorker,
  reconnaitrePageAvecWorker,
};
