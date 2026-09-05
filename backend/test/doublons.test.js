const test = require('node:test');
const assert = require('node:assert/strict');
const { normaliserEnonce } = require('../src/services/doublons.service');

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
