// Détermine la nature d'un texte extrait pour choisir le bon chemin :
//   - « qcm »   : le document contient déjà des questions -> extraction ;
//   - « cours » : texte continu sans questions            -> génération IA ;
//   - « mixte » : les deux.
// L'analyse est purement algorithmique et peu coûteuse.

function analyserDocument(texte) {
  const lignes = String(texte || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let questions = 0;
  let choix = 0;
  let reponses = 0;
  let lignesDeTexte = 0;

  for (const ligne of lignes) {
    if (/^\[Page\s+\d+\]$/i.test(ligne)) continue;
    if (/^(?:r[eé]ponse|bonne\s+r[eé]ponse|corrig[eé]|solution)\s*[:.)-]/i.test(ligne)
      || /^\d{1,4}\s*[-.) :]\s*[A-Ha-h](?:\s*[,/]\s*[A-Ha-h])*\s*$/.test(ligne)) {
      reponses += 1;
    } else if (/^\(?[A-Ha-h][).:\-]\s+\S/.test(ligne)) {
      choix += 1;
    } else if (/^(?:question\s*)?\d{1,4}\s*[-.):]\s*\S/i.test(ligne) || /\?\s*$/.test(ligne)) {
      questions += 1;
    } else {
      lignesDeTexte += 1;
    }
  }

  // Une vraie liste de QCM a plusieurs propositions par question.
  const ressembleAQcm = questions >= 3 && choix >= questions * 1.5;
  const partQuestions = (questions + choix + reponses) / Math.max(1, lignes.length);
  let type = 'cours';
  if (ressembleAQcm && partQuestions >= 0.5) type = 'qcm';
  else if (ressembleAQcm) type = 'mixte';

  return { type, questions, choix, reponses, lignes: lignes.length, lignesDeTexte };
}

module.exports = { analyserDocument };
