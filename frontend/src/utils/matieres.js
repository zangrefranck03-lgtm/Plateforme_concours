// Identité visuelle par matière — icône + couleur distincte, pour que
// chaque matière soit immédiatement reconnaissable dans la grille et les
// barres de progression. Couleurs choisies pour rester à l'écart du or
// (réservé à l'accent principal) et du rouge (réservé aux erreurs).
const STYLES = {
  'Français': { icone: '📖', couleur: '#4C6EF5' },
  'Mathématiques': { icone: '➗', couleur: '#15AABF' },
  'Histoire-Géographie': { icone: '🌍', couleur: '#0CA678' },
  'SVT': { icone: '🔬', couleur: '#40C057' },
  'Culture générale': { icone: '🧠', couleur: '#7048E8' },
  'Anglais': { icone: '🔤', couleur: '#E64980' },
};

const DEFAUT = { icone: '📘', couleur: '#5C6470' };

export function styleMatiere(nom) {
  return STYLES[nom] || DEFAUT;
}
