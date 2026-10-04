const test = require('node:test');
const assert = require('node:assert/strict');
const { parserQuestions } = require('../src/services/parseur.service');

test('parse un tableau JSON de QCM', () => {
  const json = JSON.stringify([
    { enonce: 'Q1', choix: { A: 'a', B: 'b' }, reponse_correcte: 'A', explication: 'ex' },
    { enonce: 'Q2', reponse_correcte: 'Vrai', difficulte: 'difficile' },
  ]);
  const questions = parserQuestions(json);

  assert.equal(questions.length, 2);
  assert.equal(questions[0].type_reponse, 'unique');
  assert.deepEqual(questions[0].choix, { A: 'a', B: 'b' });
  assert.equal(questions[0].explication, 'ex');
  assert.equal(questions[1].difficulte, 'difficile');
});

test('parse un objet JSON contenant une clé questions', () => {
  const json = JSON.stringify({ questions: [{ enonce: 'Q', reponse_correcte: 'A' }] });
  assert.equal(parserQuestions(json).length, 1);
});

test('parse un bloc texte question/réponse', () => {
  const texte = [
    'Q: Quelle est la capitale ?',
    'A: Ouaga',
    'B: Bobo',
    'R: A',
    'E: Ouaga est la capitale.',
    '',
    'Q: 2+2 ?',
    'R: 4',
  ].join('\n');

  const questions = parserQuestions(texte);
  assert.equal(questions.length, 2);
  assert.equal(questions[0].reponse_correcte, 'A');
  assert.equal(questions[0].explication, 'Ouaga est la capitale.');
  assert.equal(questions[1].reponse_correcte, '4');
});

test('parse un CSV avec en-tête', () => {
  const csv = 'enonce;A;B;reponse;explication\nCapitale ?;Ouaga;Bobo;A;Ouaga est la capitale\n';
  const questions = parserQuestions(csv);

  assert.equal(questions.length, 1);
  assert.equal(questions[0].choix.A, 'Ouaga');
  assert.equal(questions[0].reponse_correcte, 'A');
});

test('parse un CSV avec une virgule dans une cellule entre guillemets', () => {
  const csv = 'enonce,A,B,reponse,explication\n"Quelle ville, au Burkina Faso, est la capitale ?",Ouagadougou,Bobo-Dioulasso,A,"La capitale politique est Ouagadougou."\n';
  const questions = parserQuestions(csv);

  assert.equal(questions.length, 1);
  assert.equal(questions[0].enonce, 'Quelle ville, au Burkina Faso, est la capitale ?');
  assert.equal(questions[0].choix.A, 'Ouagadougou');
  assert.equal(questions[0].explication, 'La capitale politique est Ouagadougou.');
});

test('détecte une réponse multiple via lettres séparées par des virgules', () => {
  const json = JSON.stringify([{ enonce: 'Q', reponse_correcte: 'A,C' }]);
  assert.equal(parserQuestions(json)[0].type_reponse, 'multiple');
});

test('ne traite pas une phrase à virgules comme une réponse multiple', () => {
  const json = JSON.stringify([{ enonce: 'Q', reponse_correcte: 'La paix, la guerre' }]);
  const q = parserQuestions(json)[0];
  assert.equal(q.type_reponse, 'unique');
  assert.equal(q.reponse_correcte, 'La paix, la guerre');
});

test('rejette une réponse QCM absente des choix', () => {
  const json = JSON.stringify([{ enonce: 'Q', choix: { A: 'Oui', B: 'Non' }, reponse_correcte: 'C' }]);
  assert.deepEqual(parserQuestions(json), []);
});

test('normalise les réponses multiples répétées et borne la confiance', () => {
  const json = JSON.stringify([{ enonce: 'Q', choix: { A: 'Oui', B: 'Non' }, reponse_correcte: 'A,A', score_confiance: 4 }]);
  const q = parserQuestions(json)[0];
  assert.equal(q.type_reponse, 'unique');
  assert.equal(q.reponse_correcte, 'A');
  assert.equal(q.score_confiance, 1);
});

test('parse les QCM numérotés avec choix minuscules et réponse explicite', () => {
  const texte = [
    '421- Quelle est la capitale du Burkina Faso ?',
    'a) Ouagadougou',
    'b) Bobo-Dioulasso',
    'c) Banfora',
    'd) Koudougou',
    'Réponse : a',
    '',
    '422. Quel est le fleuve permanent du Burkina Faso ?',
    'A. Mouhoun',
    'B. Nakambé',
    'C. Nazinon',
    'D. Kou',
    'Bonne réponse: A',
  ].join('\n');

  const questions = parserQuestions(texte);
  assert.equal(questions.length, 2);
  assert.equal(questions[0].choix.A, 'Ouagadougou');
  assert.equal(questions[0].reponse_correcte, 'A');
  assert.equal(questions[1].choix.A, 'Mouhoun');
});

test('parse la variante Question numéro et corrigé', () => {
  const texte = [
    'Question 12 : Quel est le point culminant ?',
    '(A) Tenakourou',
    '(B) Nahouri',
    '(C) Bérégadougou',
    '(D) Gobnangou',
    'Corrigé - A',
  ].join('\n');

  const question = parserQuestions(texte)[0];
  assert.equal(question.enonce, 'Quel est le point culminant ?');
  assert.equal(question.reponse_correcte, 'A');
  assert.equal(question.choix.D, 'Gobnangou');
});

test('associe un corrigé séparé aux questions numérotées', () => {
  const texte = [
    '421- Quelle est la capitale du Burkina Faso ?',
    'a) Ouagadougou',
    'b) Bobo-Dioulasso',
    'c) Banfora',
    'd) Koudougou',
    '',
    'CORRIGE',
    '421 - A',
  ].join('\n');

  const question = parserQuestions(texte)[0];
  assert.equal(question.reponse_correcte, 'A');
  assert.equal(question.choix.A, 'Ouagadougou');
});

test('associe les réponses multiples d’un corrigé séparé', () => {
  const texte = [
    '12) Quelles villes sont au Burkina Faso ?',
    'A. Ouagadougou',
    'B. Bamako',
    'C. Bobo-Dioulasso',
    'D. Niamey',
    '12) A/C',
  ].join('\n');

  const question = parserQuestions(texte)[0];
  assert.equal(question.type_reponse, 'multiple');
  assert.equal(question.reponse_correcte, 'A,C');
});

test('un texte vide ne produit aucune question', () => {
  assert.deepEqual(parserQuestions('   '), []);
});
