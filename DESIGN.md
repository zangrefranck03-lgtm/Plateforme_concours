---
name: Succès Concours
description: Préparation structurée aux concours professionnels
colors:
  encre: "#1D1B4C"
  encre-50: "#F1F1FA"
  encre-100: "#E5E5F1"
  encre-400: "#45427F"
  encre-600: "#312E6E"
  encre-900: "#100F2E"
  or: "#FFB224"
  or-100: "#FFF2D6"
  or-400: "#FFC555"
  or-600: "#A86400"
  papier: "#F7F7FC"
  ardoise: "#5F6180"
  succes: "#137A55"
  erreur: "#C8372D"
  blanc: "#FFFFFF"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
  body:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  compact:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "Plus Jakarta Sans, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
rounded:
  button: "0.75rem"
  field: "1rem"
  panel: "1.5rem"
  seal: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.encre}"
    textColor: "{colors.blanc}"
    typography: "{typography.compact}"
    rounded: "{rounded.button}"
    padding: "10px 16px"
    height: "42px"
  button-secondary:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.encre}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "8px 0"
  select-filter:
    backgroundColor: "{colors.blanc}"
    textColor: "{colors.encre}"
    typography: "{typography.compact}"
    rounded: "{rounded.field}"
    padding: "8px 12px"
    height: "44px"
  priority-panel:
    backgroundColor: "{colors.or-100}"
    textColor: "{colors.encre}"
    rounded: "{rounded.panel}"
    padding: "16px"
  subject-row:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.encre}"
    typography: "{typography.compact}"
    padding: "8px 0"
  mobile-navigation:
    backgroundColor: "{colors.blanc}"
    textColor: "{colors.ardoise}"
    rounded: "{rounded.panel}"
    padding: "6px"
---

# Design System: Succès Concours

## Overview

**Creative North Star: « Le bureau du candidat »**

L’interface évoque un bureau calme et organisé où le candidat peut se concentrer sur une préparation sérieuse. Elle privilégie des repères nets, une typographie lisible et des résultats factuels; l’ambre signale l’attention plutôt que la décoration.

Le ton visuel est précis, studieux et encourageant. Il s’adresse à des candidats préparant des concours professionnels, sans reprendre les codes scolaires enfantins ni ajouter de gamification décorative.

**Key Characteristics:**
- Une encre indigo comme ancrage et couleur de navigation.
- Un papier légèrement lavande qui adoucit les surfaces de lecture.
- Un ambre réservé aux priorités et aux actions mises en évidence.
- Une hiérarchie compacte, lisible et adaptée au mobile.

## Colors

La palette associe une encre indigo sérieuse, un papier froid très clair et un ambre précis; les couleurs de succès et d’erreur restent sémantiques.

### Primary
- **Encre studieuse** (`#1D1B4C`): Titres, texte principal, navigation active et actions principales.
- **Ambre précis** (`#FFB224`): Mise en évidence des priorités et états d’attention.

### Secondary
- **Vert de réussite** (`#137A55`): Résultats positifs et progression mesurée.
- **Rouge d’erreur** (`#C8372D`): Erreurs et taux faibles qui requièrent une attention immédiate.

### Neutral
- **Papier lavande** (`#F7F7FC`): Fond général des écrans candidats.
- **Ardoise bleutée** (`#5F6180`): Texte secondaire et libellés.
- **Blanc surface** (`#FFFFFF`): Champs et surfaces de navigation.
- Les variantes existantes de l’encre sont `#F1F1FA`, `#E5E5F1`, `#45427F`, `#312E6E` et `#100F2E`.
- Les variantes existantes de l’ambre sont `#FFF2D6`, `#FFC555` et `#A86400`.

## Typography

- **Display Font:** Plus Jakarta Sans, avec repli sans-serif.
- **Body Font:** Plus Jakarta Sans, avec repli sans-serif.
- **Label/Mono Font:** Plus Jakarta Sans; les données utilisent des chiffres tabulaires, pas une police monospace.

**Caractère :** Une seule famille assure la cohérence; les changements de taille, de graisse et d’espacement construisent la hiérarchie.

### Hierarchy
- **Display** (600, 1,5 rem sur mobile et 1,875 rem à partir de `md`, interligne 1,2): Titres de page.
- **Title** (600, 1,125 rem, interligne serré de 1,25 à 1,75 selon le contexte): Titres de section et de priorité.
- **Body** (400, 1 rem, interligne 1,5): Texte courant; les blocs d’interface denses utilisent 0,875 rem.
- **Label** (600, 0,75 rem, interligne 1,33): Libellés de champ, états et données secondaires.

## Layout

Les écrans candidats utilisent un contenu centré, avec une largeur maximale de 32 rem sur téléphone et de 48 rem à partir de `md` (768 px). Les pages appliquent une marge intérieure de 20 px; sur grand écran, une barre latérale fixe de 16 rem laisse le contenu principal centré dans l’espace disponible.

La navigation devient une barre fixe en bas sur les écrans étroits et une barre latérale sur bureau. La mise en page privilégie les listes et les séparateurs plutôt que l’empilement de cartes. La progression montre son résumé d’activité dans une bande à trois colonnes qui se replie avec le contenu sur mobile.

## Elevation & Depth

Le système est en couches, avec des ombres douces limitées aux surfaces blanches bordées et à la navigation flottante. Les sections restent principalement séparées par l’espace, les filets et les surfaces teintées.

### Shadow Vocabulary
- **Surface blanche bordée** (`0 1px 2px rgb(29 27 76 / .04), 0 8px 24px -16px rgb(29 27 76 / .18)`): Profondeur ambiante légère pour les surfaces blanches.
- **Navigation mobile** (`0 10px 15px -3px rgb(0 0 0 / .1), 0 4px 6px -4px rgb(0 0 0 / .1)`): Distingue la barre fixe du contenu qu’elle survole.

## Shapes

Les boutons ont un rayon de 0,75 rem, les champs 1 rem et les panneaux principaux 1,5 rem. Les surfaces sont délimitées par des bordures complètes et discrètes; les anneaux très arrondis sont réservés aux indicateurs dédiés.

## Components

### Buttons
- **Caractère :** Sobres et retenus; l’action principale est immédiatement reconnaissable.
- **Forme :** Rayon de 0,75 rem, hauteur minimale de 42 px pour l’action principale.
- **Primary :** Fond encre, texte blanc, graisse 600 et espace horizontal de 16 px.
- **Hover / Focus :** L’état survolé assombrit ou renforce l’encre; le focus reste visible avec un contour contrasté.
- **Secondary :** Liens textuels soulignés pour les actions moins importantes.

### Cards / Containers
- **Corner Style :** Rayon de 1,5 rem pour les panneaux de priorité.
- **Background :** L’ambre pâle distingue une priorité; les surfaces de formulaire restent blanches.
- **Shadow Strategy :** Ombres souples, réservées aux surfaces blanches bordées et à la navigation mobile.
- **Border :** Bordure complète en ambre moyen pour une priorité, encre pâle pour les surfaces neutres.
- **Internal Padding :** 16 px sur petit écran; 24 px sur écran moyen ou large lorsque prévu par le composant.

### Inputs / Fields
- **Style :** Fond blanc, texte encre, bordure encre pâle, rayon de 1 rem et hauteur minimale de 44 px.
- **Focus :** Anneau ambre ou contour visible conforme au style global `:focus-visible`.
- **Error / Disabled :** Les erreurs utilisent le rouge sémantique; les contrôles désactivés conservent leur structure et réduisent leur opacité.

### Navigation
- **Desktop :** Barre latérale blanche de 256 px; l’entrée active utilise un fond encre et un texte blanc.
- **Mobile :** Barre fixe blanche translucide, arrondie, avec une ombre douce; l’entrée active reprend l’encre.
- **Labels :** Libellés courts en français, toujours associés à une icône cohérente.

### Ranked Subject List
- Une liste numérotée, séparée par des filets fins, classe les matières par taux de réussite; les données numériques utilisent des chiffres tabulaires.
- La barre de réussite utilise le vert sémantique et ne remplace jamais le taux numérique.

### Activity Strip
- Trois mesures alignées — dernier examen, série active et XP cumulés — sont séparées par des filets verticaux, sans cartes imbriquées.

## Do's and Don'ts

### Do:
- **Do** conserver Plus Jakarta Sans et les rôles de couleurs décrits ci-dessus.
- **Do** présenter BEPC, Baccalauréat, Licence et les valeurs proches comme des niveaux de concours visés.
- **Do** afficher des progrès fondés sur des réponses et résultats réellement enregistrés.
- **Do** maintenir une navigation utilisable au clavier et des contrôles tactiles d’au moins 42 px lorsqu’ils portent l’action principale.

### Don't:
- **Don't** présenter la plateforme comme un programme scolaire ou attribuer un âge aux niveaux de concours.
- **Don't** mélanger les résultats de plusieurs niveaux de concours dans une même vue de progression.
- **Don't** inventer des résultats, des tendances ou des activités pour remplir une zone vide.
- **Don't** utiliser l’ambre comme décoration généralisée; il doit garder sa valeur d’attention.
