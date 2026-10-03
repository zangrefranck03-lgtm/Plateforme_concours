// Suivi en mémoire des traitements de sources en cours.
// Volontairement sans dépendance ni persistance : après un redémarrage,
// les sources restées 'en_cours' en base sont relançables (le contrôleur
// ne bloque que si une tâche est réellement active en mémoire).

const travaux = new Map();

function demarrer(sourceId) {
  travaux.set(sourceId, {
    statut: 'en_cours',
    etape: 'preparation',
    message: 'Traitement lancé',
  });
}

function mettreAJour(sourceId, etape, message, details = {}) {
  const travail = travaux.get(sourceId);
  if (travail) {
    travail.etape = etape;
    travail.message = message;
    Object.assign(travail, details);
  }
}

function terminer(sourceId, { statut, nbQuestions = 0, nbDoublons = 0, erreur = null }) {
  travaux.set(sourceId, {
    statut,
    etape: 'termine',
    message: erreur,
    nb_questions: nbQuestions,
    nb_doublons: nbDoublons,
  });
}

function statut(sourceId) {
  return travaux.get(sourceId) || null;
}

module.exports = { demarrer, mettreAJour, terminer, statut };
