const fs = require('node:fs/promises');
const path = require('node:path');
const { ocriser, creerWorkerOcr, reconnaitrePageAvecWorker, preparerImage } = require('./ocr.service');
const { obtenirCorrecteur } = require('./correction-ocr.service');

// Formats lus nativement, sans dépendance externe.
const EXTENSIONS_TEXTE = new Set(['.txt', '.md', '.json', '.csv']);

function extensionFichier(chemin) {
  return path.extname(chemin || '').toLowerCase();
}

// Chargement paresseux : si la bibliothèque n'est pas installée, la
// fonction renvoie un message explicite plutôt que de faire planter le
// serveur au démarrage.
function charger(module) {
  try {
    return require(module);
  } catch {
    return null;
  }
}

async function extrairePdf(chemin, onProgression = () => {}) {
  const pdfModule = charger('pdf-parse');
  const PDFParse = pdfModule?.PDFParse;
  if (!PDFParse) {
    return { texte: null, erreur: "Bibliothèque 'pdf-parse' absente. Lancez `npm install` dans backend/." };
  }

  let texteNatif = '';
  let texteNatifBrut = '';
  let nbPages = 0;
  let pagesNatives = null; // [{ num, texte }] : texte natif page par page
  const avertissements = [];
  let erreurNative = null;
  let parser;
  try {
    parser = new PDFParse({ data: await fs.readFile(chemin) });
    const donnees = await parser.getText();
    texteNatifBrut = String(donnees.text || '');
    texteNatif = texteNatifBrut
      .replace(/--\s*\d+\s+of\s+\d+\s*--/gi, '')
      .trim();
    nbPages = Number(donnees.numpages ?? donnees.numPages ?? donnees.total) || 0;
    if (Array.isArray(donnees.pages)) {
      pagesNatives = donnees.pages.map((p) => ({
        num: Number(p.num),
        texte: String(p.text || '').replace(/--\s*\d+\s+of\s+\d+\s*--/gi, '').trim(),
      }));
    }
  } catch (err) {
    erreurNative = err;
  } finally {
    if (parser && typeof parser.destroy === 'function') await parser.destroy();
  }

  // Un PDF « texte » contient plusieurs centaines de caractères par page ;
  // un scan n'en a presque aucun (au mieux une page de garde). On décide
  // donc selon le ratio texte/pages, et non sur un total absolu, pour ne
  // pas rater les pages scannées d'un document partiellement textuel.
  const seuilParPage = Number(process.env.OCR_PDF_TEXT_SEUIL_PAR_PAGE || 200);
  const seuilParPageValide = Number.isFinite(seuilParPage) ? Math.max(0, seuilParPage) : 200;
  const seuilAbsolu = Number(process.env.OCR_PDF_TEXT_THRESHOLD || 80);
  const seuilAbsoluValide = Number.isFinite(seuilAbsolu) ? Math.max(0, seuilAbsolu) : 80;
  const texteNatifSuffisant = nbPages > 0
    ? texteNatif.length >= nbPages * seuilParPageValide
    : texteNatif.length >= seuilAbsoluValide;
  if (texteNatifSuffisant) {
    // Pages sans texte (scannées) dans un document majoritairement textuel : on le signale.
    const pagesSansTexte = pagesNatives ? pagesNatives.filter((p) => p.texte.length < 30) : [];
    if (nbPages > 1 && pagesNatives && pagesSansTexte.length > 0) {
      avertissements.push(`OCR non configuré pour les pages scannées (exemple : page ${pagesSansTexte[0].num}), texte natif conservé.`);
    } else if (nbPages > 1 && !pagesNatives && /--\s*\d+\s+of\s+\d+\s*--/i.test(texteNatifBrut)) {
      avertissements.push('OCR non configuré pour les pages scannées (exemple : page 2), texte natif conservé.');
    }
    // Repères « [Page N] » : permettent le ciblage par pages et l'affichage de la page source.
    const pagesAvecTexteNatif = pagesNatives ? pagesNatives.filter((p) => p.texte) : [];
    const texteRepere = pagesAvecTexteNatif.length
      ? pagesAvecTexteNatif.map((p) => `[Page ${p.num}]\n${p.texte}`).join('\n\n')
      : texteNatif;
    return { texte: texteRepere, avertissements };
  }

  const configOcr = require('./ocr.service').fournisseurConfigure();
  if (!configOcr || configOcr.fournisseur !== 'tesseract') {
    if (texteNatif) {
      if (nbPages > 0) {
        const pagesAvecTexte = (texteNatif.match(/--\s*(\d+)\s+of\s+\d+\s*--/gi) || []).length;
        if (pagesAvecTexte < nbPages) {
          const premierePageSansTexte = Math.max(2, pagesAvecTexte + 1);
          avertissements.push(`OCR non configuré pour les pages scannées (exemple : page ${premierePageSansTexte}), texte partiel conservé.`);
        }
      }
      return { texte: texteNatif, avertissements };
    }
    return {
      texte: null,
      avertissements,
      erreur: erreurNative
        ? `Lecture du PDF impossible : ${erreurNative.message}`
        : 'PDF sans couche texte exploitable et OCR non configuré.',
    };
  }

  let document;
  try {
    const convertisseur = await import('pdf-to-img');
    const scaleConfigure = Number(process.env.OCR_PDF_SCALE || 2);
    const scale = Number.isFinite(scaleConfigure) ? Math.max(1, scaleConfigure) : 2;
    document = await convertisseur.pdf(chemin, {
      scale,
      format: 'png',
      docInitParams: { disableWorker: true },
    });
  } catch (err) {
    return {
      texte: texteNatif || null,
      avertissements,
      erreur: `Rendu des pages PDF impossible pour l'OCR : ${err.message}`,
    };
  }

  const pagesConfigure = Number(process.env.OCR_PDF_MAX_PAGES || 500);
  const pagesMax = Number.isFinite(pagesConfigure) ? Math.max(1, pagesConfigure) : 500;
  const pages = [];
  const confiancePages = [];
  const pagesTotal = Math.min(Number(document.length) || pagesMax, pagesMax);
  const worker = await creerWorkerOcr(configOcr);
  const debutOcr = Date.now();

  // Correction prudente des fautes d'OCR (désactivable : OCR_CORRECTION=0).
  // Un échec de chargement du dictionnaire ne doit jamais bloquer l'import.
  let correcteur = null;
  if (process.env.OCR_CORRECTION !== '0') {
    try { correcteur = await obtenirCorrecteur(); } catch (err) {
      avertissements.push(`Correction orthographique OCR indisponible : ${err.message}`);
    }
  }
  let nbCorrections = 0;
  const motsSuspects = new Set();

  try {
    let numeroPage = 0;
    for await (const image of document) {
      if (numeroPage >= pagesMax) break;
      numeroPage += 1;
      // Prétraitement (redressement EXIF, niveaux de gris, contraste, 2400 px)
      // avant la reconnaissance : améliore la confiance moyenne sur les scans.
      const { image: imagePreparee } = await preparerImage(image);
      const { texte: textePage, confiance } = await reconnaitrePageAvecWorker(worker, imagePreparee);
      confiancePages.push({ page: numeroPage, confiance });
      let texteFinal = textePage;
      if (texteFinal && correcteur) {
        const corrige = correcteur.corrigerTexte(texteFinal);
        texteFinal = corrige.texte;
        nbCorrections += corrige.corrections.length;
        for (const mot of corrige.suspects) motsSuspects.add(mot);
      }
      if (texteFinal) pages.push(`[Page ${numeroPage}]\n${texteFinal}`);
      const secondesEcoulees = Math.max((Date.now() - debutOcr) / 1000, 0.1);
      const estimation = Math.ceil((secondesEcoulees / numeroPage) * Math.max(pagesTotal - numeroPage, 0));
      onProgression('ocr', `OCR page ${numeroPage}/${pagesTotal}`, {
        page: numeroPage,
        total: pagesTotal,
        pourcentage: Math.min(100, Math.round((numeroPage / pagesTotal) * 10000) / 100),
        estimationSecondes: estimation,
      });
    }
  } finally {
    if (typeof document.destroy === 'function') document.destroy();
    if (worker && typeof worker.terminate === 'function') await worker.terminate().catch(() => {});
  }

  // Signale les pages dont la lecture est douteuse pour que la validation
  // humaine s'y attarde (seuil réglable : OCR_CONFIANCE_MIN, 70 par défaut).
  const seuilConfiance = Number(process.env.OCR_CONFIANCE_MIN || 70);
  const pagesDouteuses = confiancePages.filter((p) => p.confiance !== null && p.confiance < seuilConfiance);
  if (pagesDouteuses.length) {
    const liste = pagesDouteuses.slice(0, 10).map((p) => `${p.page} (${p.confiance} %)`).join(', ');
    const reste = pagesDouteuses.length > 10 ? ` et ${pagesDouteuses.length - 10} autres` : '';
    avertissements.push(`Lecture OCR peu fiable, à vérifier : page ${liste}${reste}.`);
  }

  if (nbCorrections > 0) avertissements.push(`${nbCorrections} mot(s) corrigé(s) automatiquement après l'OCR.`);
  if (motsSuspects.size > 0) {
    const liste = [...motsSuspects].slice(0, 15).join(', ');
    avertissements.push(`Mots inconnus laissés tels quels, à vérifier : ${liste}${motsSuspects.size > 15 ? '…' : ''}.`);
  }

  const texteOcr = pages.join('\n\n').trim();
  if (texteOcr) return { texte: [texteNatif, texteOcr].filter(Boolean).join('\n\n'), avertissements, confiancePages, motsSuspects: [...motsSuspects], nbCorrections };
  if (texteNatif) return { texte: texteNatif, avertissements };
  return { texte: null, avertissements, erreur: 'Aucun texte n’a pu être extrait du PDF, y compris par OCR.' };
}

async function extraireDocx(chemin) {
  const mammoth = charger('mammoth');
  if (!mammoth) {
    return { texte: null, erreur: "Bibliothèque 'mammoth' absente. Lancez `npm install` dans backend/." };
  }
  const resultat = await mammoth.extractRawText({ path: chemin });
  return { texte: resultat.value };
}

async function extraireXlsx(chemin) {
  const ExcelJS = charger('exceljs');
  if (!ExcelJS) {
    return { texte: null, erreur: "Bibliothèque 'exceljs' absente. Lancez `npm install` dans backend/." };
  }
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.readFile(chemin);
  const feuille = classeur.worksheets[0];
  if (!feuille) {
    return { texte: null, erreur: 'Classeur Excel sans feuille lisible.' };
  }

  // Convertit la première feuille en texte CSV (séparateur ;) pour que le
  // parseur de questions le traite comme un tableau structuré.
  const lignes = [];
  feuille.eachRow({ includeEmpty: true }, (ligne) => {
    const valeurs = [];
    ligne.eachCell({ includeEmpty: true }, (cellule) => {
      let valeur = cellule.text ?? '';
      valeur = String(valeur).replace(/;/g, ',').trim();
      valeurs.push(valeur);
    });
    lignes.push(valeurs.join(';'));
  });
  return { texte: lignes.join('\n') };
}

// Extrait le texte brut d'un fichier stocké localement.
// Renvoie { texte } en cas de succès, { texte: null, erreur } sinon.
async function extraireTexte(chemin, onProgression = () => {}) {
  if (!chemin) {
    return { texte: null, erreur: 'Aucun fichier associé à cette source.' };
  }
  const extension = extensionFichier(chemin);

  if (EXTENSIONS_TEXTE.has(extension)) {
    try {
      return { texte: await fs.readFile(chemin, 'utf8') };
    } catch (err) {
      return { texte: null, erreur: `Lecture du fichier impossible : ${err.message}` };
    }
  }

  if (extension === '.pdf') return extrairePdf(chemin, onProgression);
  if (extension === '.docx') return extraireDocx(chemin);
  if (extension === '.xlsx') return extraireXlsx(chemin);

  // Documents scannés et formats hérités (.doc, .xls) : OCR externe.
  const texteOcr = await ocriser(chemin);
  if (texteOcr) return { texte: texteOcr };

  return {
    texte: null,
    erreur: `Extraction de "${extension || 'ce format'}" impossible : ce format nécessite un service d'OCR externe (non configuré) ou une conversion préalable en .txt/.json/.csv/.xlsx/.docx.`,
  };
}

module.exports = { extraireTexte, extensionFichier, extrairePdf };
