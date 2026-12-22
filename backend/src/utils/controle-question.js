// Vérifie qu'une question est cohérente avant sa publication.
function controlerQuestion({ enonce, choix, type_reponse: type, reponse_correcte }) {
  const problemes = [];
  const reponse = String(reponse_correcte ?? '').trim();

  if (!String(enonce ?? '').trim()) problemes.push('Énoncé vide.');
  if (!reponse) problemes.push('Réponse correcte manquante.');

  if (choix !== null && choix !== undefined) {
    if (typeof choix !== 'object' || Array.isArray(choix)) {
      return [...problemes, 'Format des choix invalide.'];
    }

    const textes = Object.values(choix).map((texte) => String(texte ?? '').trim());
    if (textes.length < 2) problemes.push('Un QCM doit avoir au moins 2 choix.');
    if (textes.some((texte) => !texte)) problemes.push('Un des choix est vide.');
    const remplis = textes.filter(Boolean);
    if (new Set(remplis).size !== remplis.length) problemes.push('Deux choix sont identiques.');

    if (reponse) {
      const lettres = Object.keys(choix).map((lettre) => lettre.toUpperCase());
      const donnees = reponse.split(',').map((lettre) => lettre.trim().toUpperCase());
      if (donnees.some((lettre) => !lettres.includes(lettre))) {
        problemes.push(`La réponse « ${reponse} » ne correspond pas aux choix (${lettres.join(', ')}).`);
      }
      if (new Set(donnees).size !== donnees.length) problemes.push('Une lettre est répétée dans la réponse.');
      if (type !== 'multiple' && donnees.length > 1) problemes.push('Une seule réponse est attendue pour ce type.');
    }
  } else if (reponse && type === 'numerique' && !/^-?\d+(\.\d+)?$/.test(reponse)) {
    problemes.push('Réponse numérique attendue (point comme séparateur décimal).');
  }

  return problemes;
}

module.exports = { controlerQuestion };
