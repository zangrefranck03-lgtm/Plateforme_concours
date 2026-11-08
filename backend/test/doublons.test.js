const test = require('node:test');
const assert = require('node:assert/strict');
const { normaliserEnonce, filtrerDoublons } = require('../src/services/doublons.service');

test('normalise la casse, les accents, la ponctuation et les espaces', () => {
  assert.equal(
    normaliserEnonce('  Quelle est la Capitale du Burkina-Faso ?!  '),
    'quelle est la capitale du burkina faso'
  );
});

test('les accents sont retirés', () => {
  assert.equal(normaliserEnonce('Éléments déjà révisés'), 'elements deja revises');
});

test('une chaîne vide est normalisée en chaîne vide', () => {
  assert.equal(normaliserEnonce('   '), '');
});

test('deux énoncés identiques modulo casse/accent donnent la même clé', () => {
  const a = normaliserEnonce('Capitale du BURKINA');
  const b = normaliserEnonce('capitale du burkina');
  assert.equal(a, b);
});

test('filtre les doublons présents dans le même lot', async () => {
  const client = {
    query: async () => ({ rows: [] }),
  };
  const questions = [
    { enonce: 'Quelle est la capitale du Burkina Faso ?' },
    { enonce: 'quelle est la capitale du burkina faso' },
  ];

  const resultat = await filtrerDoublons(client, questions, 1);

  assert.equal(resultat.uniques.length, 1);
  assert.equal(resultat.doublons.length, 1);
});

test('signale (sans supprimer) un énoncé quasi identique, par exemple avec une faute d’OCR', async () => {
  const client = { query: async () => ({ rows: [{ id: 7, enonce: 'Quelle est la capitale administrative du Burkina Faso ?' }] }) };
  const r = await filtrerDoublons(client, [{ enonce: 'Quelle est la capitale administrative du Burkina Fas0 ?' }], 1);
  assert.equal(r.doublons.length, 0);
  assert.equal(r.uniques.length, 1);
  assert.equal(r.similaires.length, 1);
  assert.equal(r.similaires[0].question_existante_id, 7);
  assert.equal(r.uniques[0].doublon_probable_de, 7);
});

test('deux questions qui ne diffèrent que par un nombre ne sont pas similaires', async () => {
  const client = { query: async () => ({ rows: [{ id: 1, enonce: 'Combien font 12 + 5 dans cet exercice de calcul mental ?' }] }) };
  const r = await filtrerDoublons(client, [{ enonce: 'Combien font 12 + 6 dans cet exercice de calcul mental ?' }], 1);
  assert.equal(r.similaires.length, 0);
});

test('deux questions sur des pays différents ne sont pas similaires', async () => {
  const client = { query: async () => ({ rows: [{ id: 1, enonce: 'Quelle est la capitale du Burkina Faso en Afrique de l’Ouest ?' }] }) };
  const r = await filtrerDoublons(client, [{ enonce: 'Quelle est la capitale du Mali en Afrique de l’Ouest ?' }], 1);
  assert.equal(r.similaires.length, 0);
});
