const test = require('node:test');
const assert = require('node:assert/strict');
const { obtenirCorrecteur, distancePonderee } = require('../src/services/correction-ocr.service');

test('corrige accents manquants et noms du glossaire', async () => {
  const c = await obtenirCorrecteur();
  const { texte } = c.corrigerTexte('Le peuple Gourmantche et la province du Zoundweogo, mine de Perkog.');
  assert.equal(texte, 'Le peuple Gourmantché et la province du Zoundwéogo, mine de Perkoa.');
});

test('ne touche pas aux noms propres absents du glossaire (Dani, Samo, Gakou, Higa)', async () => {
  const c = await obtenirCorrecteur();
  const original = 'le burkinabé Dani KOUYATE ; les Samo ; Boubacar Gakou Touré ; le lac Higa';
  assert.equal(c.corrigerTexte(original).texte, original);
});

test('ne remplace pas un mot par un mot de sens différent (potate reste signalé)', async () => {
  const c = await obtenirCorrecteur();
  const r = c.corrigerTexte('une superficie potate de 274 200 km');
  assert.equal(r.texte, 'une superficie potate de 274 200 km');
  assert.ok(r.suspects.includes('potate'));
});

test('laisse intacts sigles, nombres et mots anglais valides', async () => {
  const c = await obtenirCorrecteur();
  const original = 'FESPACO UNESCO 2024 email schema BF';
  assert.equal(c.corrigerTexte(original).texte, original);
});

test('un texte français propre ne subit aucune correction', async () => {
  const c = await obtenirCorrecteur();
  const original = "Le secteur primaire est constitué de l'agriculture, de l'élevage et de la pêche.";
  const r = c.corrigerTexte(original);
  assert.equal(r.texte, original);
  assert.equal(r.corrections.length, 0);
});

test('distance pondérée : confusion visuelle moins coûteuse qu’une substitution quelconque', () => {
  assert.ok(distancePonderee('galene', 'palene') < distancePonderee('galene', 'xalene'));
  assert.equal(distancePonderee('etude', 'étude'), 0.2);
});
