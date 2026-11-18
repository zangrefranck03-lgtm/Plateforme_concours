// Mesure la qualité de l'OCR sur un jeu de pages de référence et compare des
// configurations. Chaque page = image + liste de mots attendus (voir
// test/fixtures/ocr-bench/README.md).
//
//   npm run evaluer:ocr                  compare les configurations par défaut
//   npm run evaluer:ocr -- --dossier X   utilise un autre dossier de pages
//   npm run evaluer:ocr -- --details     liste aussi les mots manquants
//
// Le score est le rappel : mots attendus retrouvés / mots attendus. La
// confiance moyenne de Tesseract est affichée à titre indicatif seulement : un
// réglage peut l'augmenter en supprimant les passages difficiles (constaté avec
// les modes 3 et 4), ce qui ne la rend pas fiable pour comparer.

const fs = require('node:fs');
const path = require('node:path');
const { creerWorkerOcr, reconnaitrePageAvecWorker, preparerImage } = require('../src/services/ocr.service');
const { obtenirCorrecteur } = require('../src/services/correction-ocr.service');

const args = process.argv.slice(2);
const option = (nom) => { const i = args.indexOf(nom); return i === -1 ? null : args[i + 1]; };
const dossier = path.resolve(option('--dossier') || path.join(__dirname, '..', 'test', 'fixtures', 'ocr-bench'));
const details = args.includes('--details');

const CONFIGURATIONS = [
  { nom: 'actuelle (prétraitement + mode 6 + correction)', psm: 6, prep: true, correction: true },
  { nom: 'sans correction', psm: 6, prep: true, correction: false },
  { nom: 'sans prétraitement ni correction', psm: 6, prep: false, correction: false },
  { nom: 'mode 3', psm: 3, prep: true, correction: true },
  { nom: 'mode 4', psm: 4, prep: true, correction: true },
];

const normaliser = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');

function chargerPages() {
  return fs.readdirSync(dossier).filter((f) => f.endsWith('.mots.txt')).sort().map((f) => {
    const base = f.replace(/\.mots\.txt$/, '');
    const image = ['.png', '.jpg', '.jpeg'].map((e) => path.join(dossier, base + e)).find((p) => fs.existsSync(p));
    const mots = fs.readFileSync(path.join(dossier, f), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return { base, image, mots };
  }).filter((p) => p.image);
}

async function main() {
  const pages = chargerPages();
  if (pages.length === 0) throw new Error(`Aucune page de référence dans ${dossier}`);
  const correcteur = await obtenirCorrecteur();
  console.log(`${pages.length} page(s), ${pages.reduce((n, p) => n + p.mots.length, 0)} mots attendus au total\n`);

  const lignes = [];
  for (const cfg of CONFIGURATIONS) {
    const worker = await creerWorkerOcr({ fournisseur: 'tesseract', langues: ['fra'], psm: cfg.psm });
    let trouves = 0; let total = 0; let confiance = 0; let caracteres = 0;
    const manquants = [];
    try {
      for (const page of pages) {
        let image = fs.readFileSync(page.image);
        if (cfg.prep) image = (await preparerImage(image)).image;
        const lu = await reconnaitrePageAvecWorker(worker, image);
        let texte = lu.texte || '';
        if (cfg.correction) texte = correcteur.corrigerTexte(texte).texte;
        const cible = normaliser(texte);
        for (const mot of page.mots) {
          total += 1;
          if (cible.includes(normaliser(mot))) trouves += 1; else manquants.push(`${page.base}: ${mot}`);
        }
        confiance += lu.confiance || 0;
        caracteres += texte.length;
      }
    } finally { await worker.terminate(); }
    lignes.push({ cfg, rappel: trouves / total, trouves, total, confiance: confiance / pages.length, caracteres, manquants });
  }

  console.log('configuration'.padEnd(52), 'rappel'.padEnd(16), 'confiance'.padEnd(10), 'caractères');
  for (const l of lignes) {
    console.log(l.cfg.nom.padEnd(52), `${(l.rappel * 100).toFixed(1)} % (${l.trouves}/${l.total})`.padEnd(16), l.confiance.toFixed(1).padEnd(10), l.caracteres);
  }
  if (details) {
    const ref = lignes[0];
    console.log(`\nMots manquants (configuration actuelle) : ${ref.manquants.length}`);
    for (const m of ref.manquants) console.log('  -', m);
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
