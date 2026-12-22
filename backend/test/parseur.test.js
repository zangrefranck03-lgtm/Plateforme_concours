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

test('un import accepte un QCM sans corrigé, mais le parsing standard le rejette', () => {
  const texte = [
    '12. Quelle est la capitale du Burkina Faso ?',
    'A. Ouagadougou',
    'B. Bobo-Dioulasso',
  ].join('\n');

  assert.deepEqual(parserQuestions(texte), []);
  const [question] = parserQuestions(texte, { reponseOptionnelle: true });
  assert.equal(question.enonce, 'Quelle est la capitale du Burkina Faso ?');
  assert.deepEqual(question.choix, { A: 'Ouagadougou', B: 'Bobo-Dioulasso' });
  assert.equal(question.reponse_correcte, null);
  assert.deepEqual(parserQuestions('12. Question sans choix', { reponseOptionnelle: true }), []);
});

test('un QCM sans corrigé conserve son repère de page source', () => {
  const [question] = parserQuestions([
    '[Page 12]',
    '42. Quelle est la capitale du Burkina Faso ?',
    'A. Ouagadougou',
    'B. Bobo-Dioulasso',
  ].join('\n'), { reponseOptionnelle: true });

  assert.equal(question.page_source, 'p.12');
  assert.equal(question.reponse_correcte, null);
});

test('normalise les réponses multiples répétées et borne la confiance', () => {
  const json = JSON.stringify([{ enonce: 'Q', choix: { A: 'Oui', B: 'Non' }, reponse_correcte: 'A,A', score_confiance: 4 }]);
  const q = parserQuestions(json)[0];
  assert.equal(q.type_reponse, 'unique');
  assert.equal(q.reponse_correcte, 'A');
  assert.equal(q.score_confiance, 1);
});

test('une confiance absente reste inconnue au lieu d’être présentée comme 100 %', () => {
  const [question] = parserQuestions(JSON.stringify([{ enonce: 'Question', reponse_correcte: 'A' }]));
  assert.equal(question.score_confiance, null);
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

test('associe un corrige situe sur une autre page', () => {
  const texte = [
    '[Page 30]',
    '1. Quelle ville est au Burkina Faso ?',
    'A. Ouagadougou',
    'B. Bamako',
    '[Page 31]',
    'CORRIGE',
    '1 - A',
  ].join('\n');

  const question = parserQuestions(texte)[0];
  assert.equal(question.reponse_correcte, 'A');
  assert.equal(question.page_source, 'p.30');
});

test('parse les choix QCM places sur la meme ligne que la question', () => {
  const questions = parserQuestions([
    '63. Quel pays n\'est pas membre du groupe C4 ? a) Mali b) Togo c) Niger d) Tchad',
    '64. Quel age a le soleil ? a) 5 milliards b) 500 milliards c) 50 millions d) 500 millions',
    'CORRIGE',
    '63 - B',
    '64 - A',
  ].join('\n'));

  assert.equal(questions.length, 2);
  assert.equal(questions[0].enonce, "Quel pays n'est pas membre du groupe C4 ?");
  assert.equal(questions[0].choix.C, 'Niger');
  assert.equal(questions[0].reponse_correcte, 'B');
});

test('regroupe les choix qui se poursuivent sur plusieurs lignes', () => {
  const questions = parserQuestions([
    '10. Quel est le bon enonce ?',
    'A. Premiere partie du choix qui se poursuit',
    'sur la ligne suivante et reste dans le choix A.',
    'B. Deuxieme choix',
    'C. Troisieme choix en deux lignes',
    'avec un complement important.',
    'D. Quatrieme choix',
    'CORRIGE',
    '10 - A',
  ].join('\n'));

  assert.equal(questions.length, 1);
  assert.match(questions[0].choix.A, /ligne suivante/);
  assert.match(questions[0].choix.C, /complement important/);
  assert.equal(questions[0].reponse_correcte, 'A');
});

test('sépare les choix regroupés sur une ligne et lit un corrigé en colonnes', () => {
  const questions = parserQuestions([
    '1. Histoire du Burkina Faso 104 1 - 104',
    '2. Géographie du Burkina Faso 103 105 - 207',
    '1. En quelle année la Haute-Volta a-t-elle accédé à l’indépendance ?',
    'A. 1962 B. 1958',
    '[Page 2]',
    'Nom du document | Page 2',
    'C. 1964 D. 1960',
    '2. Quelle est la date de la fête de l’indépendance ?',
    'A. 3 janvier B. 5 août',
    'C. 11 décembre D. 4 août',
    '217. Quel est l’âge minimum pour être candidat selon la Constitution de',
    '1991 ?',
    'A. 25 ans B. 40 ans',
    'C. 35 ans D. 30 ans',
    '3. Quel prix Nobel Mandela a-t-il reçu ?',
    'A. Le prix Nobel de la paix (avec F. W. de Klerk) B. Le prix Nobel d’économie',
    'C. Le prix Nobel de médecine D. Le prix Nobel de littérature',
    '1000. Quelle est la dernière question ?',
    'A. Choix A B. Choix B',
    'C. Choix C D. Choix D',
    'CORRIGÉ',
    '1 C 126 D 251 C 376 A 501 A 626 A 751 A 876 D',
    '2 A 3 A 217 D',
    '100',
    '0 D',
  ].join('\n'), { reponseOptionnelle: true });

  assert.equal(questions.length, 5);
  assert.deepEqual(questions[0].choix, {
    A: '1962',
    B: '1958',
    C: '1964',
    D: '1960',
  });
  assert.equal(questions[0].reponse_correcte, 'C');
  assert.equal(questions[1].reponse_correcte, 'A');
  assert.equal(questions[2].enonce, 'Quel est l’âge minimum pour être candidat selon la Constitution de 1991 ?');
  assert.equal(questions[2].reponse_correcte, 'D');
  assert.equal(questions[3].choix.A, 'Le prix Nobel de la paix (avec F. W. de Klerk)');
  assert.equal(questions[3].choix.F, undefined);
  assert.equal(questions[3].reponse_correcte, 'A');
  assert.equal(questions[4].reponse_correcte, 'D');
});
