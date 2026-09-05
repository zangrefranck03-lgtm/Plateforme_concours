const fs = require('node:fs/promises');
const path = require('node:path');
const { ocriser } = require('./ocr.service');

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

async function extrairePdf(chemin) {
  const pdfParse = charger('pdf-parse');
  if (!pdfParse) {
    return { texte: null, erreur: "Bibliothèque 'pdf-parse' absente. Lancez `npm install` dans backend/." };
  }
  const donnees = await pdfParse(await fs.readFile(chemin));
  return { texte: donnees.text };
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
async function extraireTexte(chemin) {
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

  if (extension === '.pdf') return extrairePdf(chemin);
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

module.exports = { extraireTexte, extensionFichier };
