const test = require('node:test');
const assert = require('node:assert/strict');
const { analyserDocument } = require('../src/services/analyse-document.service');

test('détecte un document de cours', () => {
  const r = analyserDocument('[Page 1]\nLes secteurs d’activités du pays.\nLe secteur primaire contribue pour 33,4 % au PIB.\nLe secteur tertiaire regroupe les services.');
  assert.equal(r.type, 'cours');
});

test('détecte un QCM numéroté avec propositions et corrigé', () => {
  const texte = [
    '1. Capitale du Burkina ?', 'A. Bobo', 'B. Ouagadougou', 'C. Kaya', 'D. Dori',
    '2. Moyenne de 2, 4 et 6 ?', 'A. 2', 'B. 4', 'C. 6', 'D. 8',
    '3. Chef-lieu du Houet ?', 'A. Bobo-Dioulasso', 'B. Banfora', 'C. Orodara', 'D. Dédougou',
    '1 - B', '2 - B', '3 - A',
  ].join('\n');
  const r = analyserDocument(texte);
  assert.equal(r.type, 'qcm');
  assert.equal(r.questions, 3);
  assert.equal(r.reponses, 3);
});

test('un cours contenant une ou deux questions rhétoriques reste un cours', () => {
  const r = analyserDocument('Introduction au droit.\nQu’est-ce qu’une loi ?\nElle est votée par le Parlement.\nElle s’applique à tous.');
  assert.equal(r.type, 'cours');
});
