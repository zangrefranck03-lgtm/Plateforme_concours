// Compare la réponse d'un candidat à la réponse correcte enregistrée,
// selon le type de réponse de la question. Centralisé ici pour que la
// logique soit identique en examen blanc et en révision libre.

function normaliser(valeur) {
  return String(valeur ?? '').trim().toLowerCase();
}

function evaluerReponse(question, reponseDonnee) {
  const { type_reponse: type, reponse_correcte: correcte } = question;

  switch (type) {
    case 'multiple': {
      // reponse_correcte stockée sous forme "A,C" — comparaison ensembliste,
      // insensible à l'ordre et aux espaces.
      const attendu = new Set(correcte.split(',').map(normaliser).filter(Boolean));
      const donne = new Set(String(reponseDonnee ?? '').split(',').map(normaliser).filter(Boolean));
      if (attendu.size !== donne.size) return false;
      for (const val of attendu) if (!donne.has(val)) return false;
      return true;
    }
    case 'numerique': {
      const attendu = parseFloat(correcte);
      const donne = parseFloat(reponseDonnee);
      if (Number.isNaN(attendu) || Number.isNaN(donne)) return false;
      return Math.abs(attendu - donne) < 1e-9;
    }
    case 'vrai_faux':
    case 'unique':
    default:
      return normaliser(correcte) === normaliser(reponseDonnee);
  }
}

module.exports = { evaluerReponse };
