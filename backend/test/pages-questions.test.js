const test = require('node:test');
const assert = require('node:assert/strict');
const { attribuerPages, retirerReperesPage } = require('../src/services/pages-questions.service');

const TEXTE = [
  '[Page 3]', '1. Quelle est la capitale du Burkina Faso ?', 'A. Bobo', 'B. Ouagadougou',
  '[Page 4]', '2. Combien de régions compte le Burkina Faso aujourd’hui ?', 'A. 13', 'B. 14',
  '[Page 9]', '3. Quel fleuve traverse la ville de Bamako ?', 'A. Niger',
].join('\n');

test('attribue à chaque question la page où elle apparaît', () => {
  const qs = [
    { enonce: 'Quelle est la capitale du Burkina Faso ?' },
    { enonce: 'Combien de régions compte le Burkina Faso aujourd’hui ?' },
    { enonce: 'Quel fleuve traverse la ville de Bamako ?' },
  ];
  assert.equal(attribuerPages(qs, TEXTE), 3);
  assert.deepEqual(qs.map((q) => q.page_source), ['p.3', 'p.4', 'p.9']);
});

test('retrouve la page malgré des accents ou de la ponctuation différents', () => {
  const qs = [{ enonce: 'Combien de regions compte le Burkina Faso aujourd hui' }];
  attribuerPages(qs, TEXTE);
  assert.equal(qs[0].page_source, 'p.4');
});

test('sans repères de page ou question introuvable : page_source reste absente', () => {
  const qs = [{ enonce: 'Une question qui nexiste pas dans ce document du tout' }];
  assert.equal(attribuerPages(qs, TEXTE), 0);
  assert.equal(qs[0].page_source, undefined);
  const q2 = [{ enonce: 'Quelle est la capitale du Burkina Faso ?' }];
  assert.equal(attribuerPages(q2, 'texte simple sans repères'), 0);
});

test('retirer les repères ne touche pas au reste du texte', () => {
  assert.equal(retirerReperesPage('[Page 1]\nligne a\n[Page 2]\nligne b'), 'ligne a\nligne b');
});
