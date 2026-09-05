// Service d'OCR pluggable pour les documents scannés (section 18 du cahier
// des charges : « Service d'OCR dédié, appelé par lot lors de l'import »).
//
// Aucun fournisseur n'est branché par défaut : ocriser() renvoie null tant
// qu'OCR_PROVIDER et ses clés ne sont pas définis. Contrat attendu pour un
// futur fournisseur : renvoyer le texte brut extrait, ou null si
// indisponible.

function fournisseurConfigure() {
  const fournisseur = (process.env.OCR_PROVIDER || '').trim().toLowerCase();
  if (fournisseur === 'tesseract') return 'tesseract';
  if (fournisseur === 'google' && process.env.GOOGLE_VISION_API_KEY) return 'google';
  return null;
}

async function ocriser(chemin) {
  const fournisseur = fournisseurConfigure();
  if (!fournisseur) return null;

  if (fournisseur === 'tesseract') {
    try {
      const { createWorker } = require('tesseract.js');
      const worker = await createWorker('fra');
      const { data } = await worker.recognize(chemin);
      await worker.terminate();
      return data.text || null;
    } catch (err) {
      console.error('Erreur OCR tesseract :', err);
      return null;
    }
  }

  // fournisseur === 'google' : brancher Google Vision (ou équivalent) ici,
  // en appelant son API par lot. Non implémenté faute de clé.
  return null;
}

module.exports = { ocriser };
