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

const { parse: parseCSV } = require('csv-parse/sync');

const DIFFICULTES = new Set(['facile', 'moyen', 'difficile']);

function normaliserDifficulte(valeur) {
  const v = String(valeur || '').trim().toLowerCase();
  return DIFFICULTES.has(v) ? v : 'moyen';
}

function normaliserConfiance(valeur) {
  if (typeof valeur !== 'number' || !Number.isFinite(valeur)) return null;
  return Math.min(1, Math.max(0, valeur));
}

function normaliserReponseCourte(valeur) {
  const brut = String(valeur || '').trim().toUpperCase();
  const lettres = brut.match(/[A-H]/g);
  if (!lettres || /[^A-H, /+etou]/i.test(brut)) return null;
  return [...new Set(lettres)].join(',');
}

function decouperChoixEnLigne(texte) {
  const brut = String(texte || '').trim();
  const candidates = [...brut.matchAll(/(?:^|\s)\(?([A-Ha-h])(?:\)|[.:;-])\s+/g)]
    .map((match) => ({ lettre: match[1].toUpperCase(), index: match.index + match[0].search(/\(?[A-Ha-h](?:\)|[.:;-])/i) }));
  const positions = [];
  for (const candidate of candidates) {
    if (!positions.length
      || candidate.lettre.charCodeAt(0) === positions[positions.length - 1].lettre.charCodeAt(0) + 1) {
      positions.push(candidate);
    }
  }
  if (positions.length < 2) return null;

  const enonce = brut.slice(0, positions[0].index).trim();
  const choix = {};
  positions.forEach((position, index) => {
    const debut = position.index + (brut.slice(position.index).match(/^\(?[A-Ha-h](?:\)|[.:;-])\s*/)?.[0].length || 0);
    const fin = positions[index + 1]?.index ?? brut.length;
    const valeur = brut.slice(debut, fin).trim();
    if (valeur) choix[position.lettre] = valeur;
  });
  return Object.keys(choix).length >= 2 ? { enonce, choix } : null;
}

function extraireChoixEnLigne(texte) {
  const resultat = decouperChoixEnLigne(texte);
  return resultat?.enonce ? resultat : null;
}

// Normalise un objet "brouillon" en question exploitable par la banque.
// Renvoie null si l'énoncé ou la réponse correcte est absente.
function construireQuestion(
  { enonce, choix, reponse_correcte, explication, difficulte, type_question, score_confiance, page_source },
  { reponseOptionnelle = false } = {}
) {
  const enonceNettoye = String(enonce || '').trim();
  const reponse = String(reponse_correcte || '').trim();
  if (!enonceNettoye || (!reponse && !reponseOptionnelle)) return null;
  const nbChoix = choix && typeof choix === 'object' && !Array.isArray(choix)
    ? Object.values(choix).filter((valeur) => String(valeur ?? '').trim()).length
    : 0;
  if (!reponse && nbChoix < 2) return null;

  const morceaux = [...new Set(reponse.split(',').map((m) => m.trim()).filter(Boolean))];
  const toutesDesLettres = morceaux.every((m) => /^[A-Ha-h]$/.test(m));
  const reponsesNormalisees = toutesDesLettres ? morceaux.map((m) => m.toUpperCase()) : morceaux;

  let choixNormalise = null;
  if (choix && typeof choix === 'object' && !Array.isArray(choix)) {
    choixNormalise = {};
    for (const [lettre, texte] of Object.entries(choix)) {
      const valeur = String(texte ?? '').trim();
      if (valeur) choixNormalise[lettre.toUpperCase()] = valeur;
    }
    if (Object.keys(choixNormalise).length === 0) choixNormalise = null;
  }

  if (choixNormalise && toutesDesLettres && reponsesNormalisees.some((lettre) => !choixNormalise[lettre])) {
    return null;
  }

  const typeReponse = reponsesNormalisees.length > 1 && toutesDesLettres ? 'multiple' : 'unique';
  const reponseFinale = !reponse ? null : (toutesDesLettres ? reponsesNormalisees.join(',') : reponse);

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
    score_confiance: normaliserConfiance(score_confiance),
    page_source: page_source || null,
  };
}

function parserJSON(texte, options) {
  let donnees;
  try {
    donnees = JSON.parse(texte);
  } catch {
    return [];
  }
  const elements = Array.isArray(donnees)
    ? donnees
    : (Array.isArray(donnees?.questions) ? donnees.questions : [donnees]);
  return elements.map((item) => construireQuestion(item, options)).filter(Boolean);
}

function parserTexteBlocs(texte, options) {
  const questions = [];
  const blocs = texte.split(/\n\s*\n/);

  for (const bloc of blocs) {
    const page = bloc.match(/\[Page\s+(\d+)\]/i)?.[1];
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

    const question = construireQuestion(
      { enonce, choix, reponse_correcte: reponse, explication, difficulte, page_source: page ? `p.${page}` : null },
      options
    );
    if (question) questions.push(question);
  }

  return questions;
}

function parserQcmNumerotes(texte, options) {
  const brouillons = [];
  const corriges = new Map();
  let courant = null;
  let pageCourante = null;
  let dernierChoix = null;
  let dansCorrige = false;
  let numeroCorrigeIncomplet = null;

  const finaliser = () => {
    if (!courant) return;
    if (!courant.reponse_correcte && Object.keys(courant.choix).length >= 2 && corriges.has(courant.numero)) {
      courant.reponse_correcte = corriges.get(courant.numero);
    }
    brouillons.push(courant);
    courant = null;
  };

  for (const ligneBrute of String(texte).split(/\r?\n/)) {
    const ligne = ligneBrute.trim();
    if (!ligne) continue;

    const marqueurPage = /^\[Page\s+(\d+)\]/i.exec(ligne);
    if (marqueurPage) {
      pageCourante = `p.${marqueurPage[1]}`;
      continue;
    }
    if (/^.+\|\s*page\s+\d+\s*$/i.test(ligne)) continue;

    const debutQuestion = /^(?:question\s*)?(\d{1,5})\s*[-.):]\s*(.+)$/i.exec(ligne);
    const ligneCorrige = /^(?:question\s*)?(\d{1,5})\s*[-.):]\s*(?:r[eé]ponse\s*[:.)-]?\s*)?([A-Ha-h](?:\s*(?:[,/+]|\s+et\s+|\s+ou\s+)[A-Ha-h])*)\s*$/i.exec(ligne);
    const choix = /^(?:\(?)([A-Ha-h])(?:\)|[.:;-])\s*(.+)$/.exec(ligne);
    const reponse = /^(?:r[eé]ponse|bonne\s+r[eé]ponse|corrig[eé]|r)\s*[:.)-]\s*(.+)$/i.exec(ligne);

    if (/^corrig[ée]\s*$/i.test(ligne)) {
      finaliser();
      dansCorrige = true;
      continue;
    }

    if (dansCorrige) {
      let lignePaires = ligne;
      if (numeroCorrigeIncomplet) {
        const suiteNumero = /^(\d)\s+([A-Ha-h])(?=\s|$)/.exec(lignePaires);
        if (suiteNumero) {
          corriges.set(`${numeroCorrigeIncomplet}${suiteNumero[1]}`, suiteNumero[2].toUpperCase());
          lignePaires = lignePaires.slice(suiteNumero[0].length);
        }
        numeroCorrigeIncomplet = null;
      }

      const nombreIncomplet = /^(\d{1,3})$/.exec(lignePaires.trim());
      if (nombreIncomplet) {
        numeroCorrigeIncomplet = nombreIncomplet[1];
        continue;
      }

      const paires = /(?:^|\s)(\d{1,4})(?:\s*[-.):]\s*|\s+)([A-Ha-h])(?=\s|$)/g;
      for (const paire of lignePaires.matchAll(paires)) {
        corriges.set(paire[1], paire[2].toUpperCase());
      }
      continue;
    }

    if (ligneCorrige && !/[?¿]/.test(ligne) && ligne.length <= 40) {
      const reponseCourte = normaliserReponseCourte(ligneCorrige[2]);
      if (reponseCourte) corriges.set(ligneCorrige[1], reponseCourte);
    } else if (debutQuestion) {
      finaliser();
      const inline = extraireChoixEnLigne(debutQuestion[2]);
      courant = {
        numero: debutQuestion[1],
        enonce: inline?.enonce || debutQuestion[2],
        choix: inline?.choix || {},
        reponse_correcte: null,
        page_source: pageCourante,
      };
      dernierChoix = inline ? Object.keys(inline.choix).at(-1) : null;
    } else if (courant && choix) {
      const choixEnLigne = decouperChoixEnLigne(ligne);
      if (choixEnLigne) {
        Object.assign(courant.choix, choixEnLigne.choix);
        dernierChoix = Object.keys(choixEnLigne.choix).at(-1);
      } else {
        dernierChoix = choix[1].toUpperCase();
        courant.choix[dernierChoix] = choix[2].trim();
      }
    } else if (courant && reponse) {
      courant.reponse_correcte = normaliserReponseCourte(reponse[1]) || reponse[1].trim();
    } else if (courant && !/^(?:corrig[eé]|correction|r[eé]ponses?|bonne[s]?\s+r[eé]ponse)/i.test(ligne)) {
      if (dernierChoix && courant.choix[dernierChoix]) {
        courant.choix[dernierChoix] += ` ${ligne}`;
      } else if (!courant.reponse_correcte && Object.keys(courant.choix).length === 0) {
        courant.enonce += ` ${ligne}`;
      }
    }
  }
  finaliser();
  for (const brouillon of brouillons) {
    if (!brouillon.reponse_correcte && Object.keys(brouillon.choix).length >= 2 && corriges.has(brouillon.numero)) {
      brouillon.reponse_correcte = corriges.get(brouillon.numero);
    }
  }
  return brouillons.map((brouillon) => construireQuestion(brouillon, options)).filter(Boolean);
}

function parserCSV(texte, options) {
  const premiereLigne = texte.split(/\r?\n/, 1)[0] || '';
  const delimiteur = premiereLigne.includes(';') ? ';' : ',';
  let lignes;
  try {
    lignes = parseCSV(texte, {
      delimiter: delimiteur,
      bom: true,
      relax_column_count: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch {
    return [];
  }
  if (lignes.length < 2) return [];

  const entetes = lignes[0].map((h) => String(h).trim().toLowerCase());
  const indexDe = (noms) => entetes.findIndex((h) => noms.includes(h));

  const iEnonce = indexDe(['enonce', 'question']);
  const iReponse = indexDe(['reponse', 'reponse_correcte', 'bonne_reponse']);
  const iExplication = indexDe(['explication']);
  const iDifficulte = indexDe(['difficulte', 'difficulty']);
  const lettres = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const iChoix = lettres.map((l) => indexDe([l]));

  if (iEnonce < 0 || (iReponse < 0 && !options?.reponseOptionnelle)) return [];

  const questions = [];
  for (const cellules of lignes.slice(1)) {
    const choix = {};
    lettres.forEach((l, idx) => {
      const i = iChoix[idx];
      if (i >= 0 && cellules[i]) choix[l.toUpperCase()] = cellules[i];
    });

    const question = construireQuestion({
      enonce: cellules[iEnonce],
      choix: Object.keys(choix).length ? choix : null,
      reponse_correcte: iReponse >= 0 ? cellules[iReponse] : null,
      explication: iExplication >= 0 ? cellules[iExplication] : null,
      difficulte: iDifficulte >= 0 ? cellules[iDifficulte] : null,
    }, options);
    if (question) questions.push(question);
  }
  return questions;
}

// Point d'entrée unique : détecte le format puis délègue au bon parseur.
function parserQuestions(texte, options = {}) {
  if (!texte || !String(texte).trim()) return [];
  const contenu = String(texte).trim();

  if (contenu.startsWith('[') || contenu.startsWith('{')) {
    const json = parserJSON(contenu, options);
    if (json.length) return json;
  }

  const premiereLigne = contenu.split(/\r?\n/)[0] || '';
  if ((premiereLigne.includes(';') || premiereLigne.includes(',')) && /enonce|question/i.test(premiereLigne)) {
    return parserCSV(contenu, options);
  }

  const qcmNumerotes = parserQcmNumerotes(contenu, options);
  if (qcmNumerotes.length) return qcmNumerotes;
  return parserTexteBlocs(contenu, options);
}

module.exports = { parserQuestions, construireQuestion, parserQcmNumerotes };
