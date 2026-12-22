const test = require('node:test');
const assert = require('node:assert/strict');

const { preparerTextePourQuestions } = require('../src/services/ciblage-extraction.service');
const { parserQuestions } = require('../src/services/parseur.service');

test('conserve le corrigé hors des pages ciblées et l’associe aux questions', () => {
  const texte = [
    '[Page 1]',
    '1. En quelle année la Haute-Volta a-t-elle accédé à l’indépendance ?',
    'A. 1962 B. 1958',
    'C. 1964 D. 1960',
    '217. Quel est l’âge minimum pour être candidat selon la Constitution de',
    '1991 ?',
    'A. 25 ans B. 40 ans',
    'C. 35 ans D. 30 ans',
    '[Page 2]',
    'Nom du document | Page 2',
    'CORRIGÉ',
    '1 C 217 D',
  ].join('\n');

  const prepare = preparerTextePourQuestions(texte, { pagesCibles: '1' });
  const questions = parserQuestions(prepare.texte, { reponseOptionnelle: true });

  assert.equal(questions.length, 2);
  assert.equal(questions[0].reponse_correcte, 'C');
  assert.deepEqual(questions[0].choix, {
    A: '1962',
    B: '1958',
    C: '1964',
    D: '1960',
  });
  assert.equal(questions[1].enonce, 'Quel est l’âge minimum pour être candidat selon la Constitution de 1991 ?');
  assert.equal(questions[1].reponse_correcte, 'D');
});
