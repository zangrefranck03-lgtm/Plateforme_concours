const test = require('node:test');
const assert = require('node:assert/strict');

const { fournisseurConfigure } = require('../src/services/ocr.service');

const tesseract = require('tesseract.js');

test('fournisseurConfigure retourne les langages Tesseract configurés', () => {
  const ancienProvider = process.env.OCR_PROVIDER;
  const ancienneLangue = process.env.OCR_LANGS;

  process.env.OCR_PROVIDER = 'tesseract';
  process.env.OCR_LANGS = 'fra+eng';

  try {
    assert.deepEqual(fournisseurConfigure(), {
      fournisseur: 'tesseract',
      langues: ['fra', 'eng'],
      psm: 6,
    });
  } finally {
    if (ancienProvider === undefined) delete process.env.OCR_PROVIDER;
    else process.env.OCR_PROVIDER = ancienProvider;

    if (ancienneLangue === undefined) delete process.env.OCR_LANGS;
    else process.env.OCR_LANGS = ancienneLangue;
  }
});

test('ocriser applique le mode de segmentation Tesseract configuré', async () => {
  const ancienProvider = process.env.OCR_PROVIDER;
  const ancienneLangue = process.env.OCR_LANGS;
  const ancienPsm = process.env.OCR_PSM;

  process.env.OCR_PROVIDER = 'tesseract';
  process.env.OCR_LANGS = 'fra+eng';
  process.env.OCR_PSM = '6';

  const originalCreateWorker = tesseract.createWorker;
  const calls = [];

  try {
    tesseract.createWorker = async (langue) => {
      const worker = {
        setParameters: async (params) => {
          calls.push({ type: 'setParameters', params });
        },
        recognize: async (chemin) => {
          calls.push({ type: 'recognize', chemin });
          return { data: { text: 'Question 1 : réponse A' } };
        },
        terminate: async () => {
          calls.push({ type: 'terminate' });
        },
      };

      calls.push({ type: 'createWorker', langue });
      return worker;
    };

    const { ocriser } = require('../src/services/ocr.service');
    const resultat = await ocriser('scan.png');

    assert.equal(resultat, 'Question 1 : réponse A');
    assert.deepEqual(calls.some((call) => call.type === 'setParameters' && call.params && call.params.tessedit_pageseg_mode === '6'), true);
    assert.equal(calls.some((call) => call.type === 'recognize' && call.chemin === 'scan.png'), true);
  } finally {
    tesseract.createWorker = originalCreateWorker;

    if (ancienProvider === undefined) delete process.env.OCR_PROVIDER;
    else process.env.OCR_PROVIDER = ancienProvider;

    if (ancienneLangue === undefined) delete process.env.OCR_LANGS;
    else process.env.OCR_LANGS = ancienneLangue;

    if (ancienPsm === undefined) delete process.env.OCR_PSM;
    else process.env.OCR_PSM = ancienPsm;
  }
});

test('creerWorkerOcr explique comment corriger un modèle OCR inaccessible', async () => {
  const tesseract = require('tesseract.js');
  const originalCreateWorker = tesseract.createWorker;
  tesseract.createWorker = async () => { throw new Error('language data missing'); };

  try {
    const { creerWorkerOcr } = require('../src/services/ocr.service');
    await assert.rejects(
      () => creerWorkerOcr({ fournisseur: 'tesseract', langues: ['fra'], psm: 6 }),
      /Modèles OCR absents.*npm install.*@tesseract\.js-data\/fra/
    );
  } finally {
    tesseract.createWorker = originalCreateWorker;
  }
});
