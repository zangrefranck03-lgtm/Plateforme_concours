const test = require('node:test');
const assert = require('node:assert/strict');
const { controlerQuestion } = require('../src/utils/controle-question');

const base = {
  enonce: 'Question ?',
  choix: { A: 'Choix 1', B: 'Choix 2' },
  type_reponse: 'unique',
  reponse_correcte: 'A',
};

test('accepte les questions cohérentes', () => {
  assert.deepEqual(controlerQuestion(base), []);
  assert.deepEqual(controlerQuestion({ ...base, type_reponse: 'multiple', reponse_correcte: 'a, B' }), []);
  assert.deepEqual(controlerQuestion({
    ...base,
    choix: null,
    type_reponse: 'numerique',
    reponse_correcte: '3.5',
  }), []);
});

test('signale les énoncés, choix et réponses incohérents', () => {
  for (const changement of [
    { enonce: ' ' },
    { reponse_correcte: null },
    { reponse_correcte: 'E' },
    { reponse_correcte: 'A,B' },
    { choix: { A: 'Choix 1' } },
    { choix: { A: 'Choix 1', B: '' } },
    { choix: { A: 'Même choix', B: 'Même choix' } },
    { choix: null, type_reponse: 'numerique', reponse_correcte: '3,5' },
  ]) {
    assert.ok(controlerQuestion({ ...base, ...changement }).length, JSON.stringify(changement));
  }
});
