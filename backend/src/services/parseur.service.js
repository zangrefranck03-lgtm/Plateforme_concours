// Parseur déterministe de questions QCM — 100 % algorithmique, sans IA.
// Accepte trois formats structurés, adaptés aux bibliothèques des fondateurs :
//
//   1. JSON : un tableau d'objets, ou { "questions": [...] }, ou un objet seul.
//      Champs : enonce, choix { "A": "...", ... }, reponse_correcte,
//               explication, difficulte, type_question, score_confiance.
//
//   2. Texte par blocs séparés par une ligne vide :
//        Q: énoncé
//        A: choix           (lettres A à D)
//        B: choix
//        R: A               (ou "A,C" pour plusieurs réponses)
//        E: explication     (optionnel)
//        Diff: facile       (optionnel)
//
//   3. CSV avec ligne d'en-tête (séparateur , ou ;) :
//        enonce;A;B;C;D;reponse;explication
//
// Chaque question produite est prête à être insérée en file de validation.

const DIFFICULTES = new Set(['facile', 'moyen', 'difficile']);

function normaliserDifficulte(valeur) {
  const v = String(valeur || '').trim().toLowerCase();
  return DIFFICULTES.has(v) ? v : 'moyen';
}

// Normalise un objet "brouillon" en question exploitable par la banque.
// Renvoie null si l'énoncé ou la réponse correcte est absente.
function construireQuestion({ enonce, choix, reponse_correcte, explication, difficulte, type_question, score_confiance }) {
  const enonceNettoye = String(enonce || '').trim();
  const reponse = String(reponse_correcte || '').trim();
  if (!enonceNettoye || !reponse) return null;

  const morceaux = reponse.split(',').map((m) => m.trim()).filter(Boolean);
  const toutesDesLettres = morceaux.every((m) => /^[A-Ha-h]$/.test(m));
  const typeReponse = morceaux.length > 1 && toutesDesLettres ? 'multiple' : 'unique';
  const reponseFinale = toutesDesLettres ? morceaux.map((m) => m.toUpperCase()).join(',') : reponse;

  let choixNormalise = null;
  if (choix && typeof choix === 'object' && !Array.isArray(choix)) {
    choixNormalise = {};
    for (const [lettre, texte] of Object.entries(choix)) {
      const valeur = String(texte ?? '').trim();
      if (valeur) choixNormalise[lettre.toUpperCase()] = valeur;
    }
    if (Object.keys(choixNormalise).length === 0) choixNormalise = null;
  }

  const typeQuestion = typeof type_question === 'string' && type_question.trim()
    ? type_question.trim().toLowerCase()
    : null;

  return {
    enonce: enonceNettoye,
    choix: choixNormalise,
    type_reponse: typeReponse,
    reponse_correcte: reponseFinale,
    explication: explication ? String(explication).trim() : null,
    difficulte: normaliserDifficulte(difficulte),
    type_question: typeQuestion,
    score_confiance: typeof score_confiance === 'number' ? score_confiance : 1,
  };
}

function parserJSON(texte) {
  let donnees;
  try {
    donnees = JSON.parse(texte);
  } catch {
    return [];
  }
  const elements = Array.isArray(donnees)
    ? donnees
    : (Array.isArray(donnees?.questions) ? donnees.questions : [donnees]);
  return elements.map((item) => construireQuestion(item)).filter(Boolean);
}

function parserTexteBlocs(texte) {
  const questions = [];
  const blocs = texte.split(/\n\s*\n/);

  for (const bloc of blocs) {
    let enonce = null;
    let reponse = null;
    let explication = null;
    let difficulte = null;
    const choix = {};

    for (const ligneBrute of bloc.split('\n')) {
      const ligne = ligneBrute.trim();
      if (!ligne) continue;

      const q = /^Q\s*[:)]\s*(.+)$/i.exec(ligne);
      const r = /^R\s*[:)]\s*(.+)$/i.exec(ligne);
      const e = /^E\s*[:)]\s*(.+)$/i.exec(ligne);
      const d = /^Diff\s*[:)]\s*(.+)$/i.exec(ligne);
      const c = /^([A-D])\s*[:)]\s*(.+)$/i.exec(ligne);

      if (q) enonce = q[1];
      else if (r) reponse = r[1];
      else if (e) explication = e[1];
      else if (d) difficulte = d[1];
      else if (c) choix[c[1].toUpperCase()] = c[2];
    }

    const question = construireQuestion({ enonce, choix, reponse_correcte: reponse, explication, difficulte });
    if (question) questions.push(question);
  }

  return questions;
}

function parserCSV(texte) {
  const lignes = texte.split(/\r?\n/).filter((l) => l.trim());
  if (lignes.length < 2) return [];

  const delimiteur = lignes[0].includes(';') ? ';' : ',';
  const entetes = lignes[0].split(delimiteur).map((h) => h.trim().toLowerCase());
  const indexDe = (noms) => entetes.findIndex((h) => noms.includes(h));

  const iEnonce = indexDe(['enonce', 'question']);
  const iReponse = indexDe(['reponse', 'reponse_correcte', 'bonne_reponse']);
  const iExplication = indexDe(['explication']);
  const iDifficulte = indexDe(['difficulte', 'difficulty']);
  const lettres = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const iChoix = lettres.map((l) => indexDe([l]));

  if (iEnonce < 0 || iReponse < 0) return [];

  const questions = [];
  for (const ligne of lignes.slice(1)) {
    const cellules = ligne.split(delimiteur).map((c) => c.trim());
    const choix = {};
    lettres.forEach((l, idx) => {
      const i = iChoix[idx];
      if (i >= 0 && cellules[i]) choix[l.toUpperCase()] = cellules[i];
    });

    const question = construireQuestion({
      enonce: cellules[iEnonce],
      choix: Object.keys(choix).length ? choix : null,
      reponse_correcte: cellules[iReponse],
      explication: iExplication >= 0 ? cellules[iExplication] : null,
      difficulte: iDifficulte >= 0 ? cellules[iDifficulte] : null,
    });
    if (question) questions.push(question);
  }
  return questions;
}

// Point d'entrée unique : détecte le format puis délègue au bon parseur.
function parserQuestions(texte) {
  if (!texte || !String(texte).trim()) return [];
  const contenu = String(texte).trim();

  if (contenu.startsWith('[') || contenu.startsWith('{')) {
    const json = parserJSON(contenu);
    if (json.length) return json;
  }

  const premiereLigne = contenu.split(/\r?\n/)[0] || '';
  if ((premiereLigne.includes(';') || premiereLigne.includes(',')) && /enonce|question/i.test(premiereLigne)) {
    return parserCSV(contenu);
  }

  return parserTexteBlocs(contenu);
}

module.exports = { parserQuestions, construireQuestion };
