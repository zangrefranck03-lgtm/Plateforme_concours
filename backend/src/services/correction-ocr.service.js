// Correction prudente des fautes d'OCR, appliquée au texte reconnu.
//
// Principe : précision avant tout. Un mot n'est modifié que si
//   - il est invalide (absent du dictionnaire français et du glossaire) ;
//   - il existe UN candidat valide, visuellement plausible (confusions
//     typiques de l'OCR : g/p, rn/m, cl/d, accents manquants…), nettement
//     meilleur que les autres.
// Les sigles (MAJUSCULES), les mots avec chiffres et les noms propres
// inconnus ne sont jamais touchés, sauf s'ils sont très proches d'un terme du
// glossaire (ex. « Kayn » -> « Kaya »). Chaque correction est journalisée.

const fs = require('node:fs');
const path = require('node:path');
const nspell = require('nspell');

const CHEMIN_GLOSSAIRE = path.join(__dirname, '..', 'data', 'glossaire-bf.txt');

// Confusions visuelles fréquentes (lettre -> lettres souvent prises pour elle).
const GROUPES_CONFUSION = ['gpq', 'aoec', 'iljt', 'nuhr', 'bhl', 'vy', 'ft', 'mn', 'sz', 'cr'];
const PAIRES_CONFUSION = new Set();
for (const groupe of GROUPES_CONFUSION) {
  for (const a of groupe) for (const b of groupe) if (a !== b) PAIRES_CONFUSION.add(a + b);
}
// Confusions à plusieurs caractères.
const SUBSTITUTIONS_MULTI = [['rn', 'm'], ['m', 'rn'], ['cl', 'd'], ['d', 'cl'], ['ii', 'n'], ['vv', 'w'], ['li', 'h']];

function sansAccents(mot) {
  return mot.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Distance d'édition pondérée (Damerau-Levenshtein) : une substitution entre
// lettres visuellement proches coûte 0,4 ; une différence d'accent 0,2.
function distancePonderee(a, b) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return 0;
  if (sansAccents(x) === sansAccents(y)) return 0.2;
  const sx = sansAccents(x);
  const sy = sansAccents(y);
  const d = Array.from({ length: sx.length + 1 }, () => new Array(sy.length + 1).fill(0));
  for (let i = 0; i <= sx.length; i += 1) d[i][0] = i;
  for (let j = 0; j <= sy.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= sx.length; i += 1) {
    for (let j = 1; j <= sy.length; j += 1) {
      const sub = sx[i - 1] === sy[j - 1] ? 0 : (PAIRES_CONFUSION.has(sx[i - 1] + sy[j - 1]) ? 0.4 : 1);
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + sub);
      if (i > 1 && j > 1 && sx[i - 1] === sy[j - 2] && sx[i - 2] === sy[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[sx.length][sy.length];
}

function appliquerCasse(modele, mot) {
  if (modele === modele.toUpperCase()) return mot.toUpperCase();
  if (modele[0] === modele[0].toUpperCase()) return mot[0].toUpperCase() + mot.slice(1);
  return mot;
}

function chargerGlossaire(cheminSupplementaire) {
  const termes = new Set();
  const chemins = [CHEMIN_GLOSSAIRE, cheminSupplementaire || process.env.GLOSSAIRE_OCR_EXTRA].filter(Boolean);
  for (const chemin of chemins) {
    let contenu = '';
    try { contenu = fs.readFileSync(chemin, 'utf8'); } catch { continue; }
    for (const ligne of contenu.split(/\r?\n/)) {
      const terme = ligne.trim();
      if (terme && !terme.startsWith('#')) termes.add(terme);
    }
  }
  // On indexe aussi chaque mot isolé des termes composés (« Tin Hrassan », « Bobo-Dioulasso »).
  const mots = new Set();
  for (const terme of termes) for (const m of terme.split(/[\s\-']+/)) if (m.length >= 4) mots.add(m);
  return { termes, mots: [...mots] };
}

let correcteurPartage = null;

// Charge le dictionnaire une seule fois (≈ 5 s) et renvoie la fonction de correction.
async function obtenirCorrecteur(options = {}) {
  if (correcteurPartage && !options.cheminGlossaire) return correcteurPartage;
  const { default: dictionnaire } = await import('dictionary-fr');
  const { default: dictionnaireAnglais } = await import('dictionary-en');
  const verificateur = nspell(dictionnaire);
  // Les mots anglais valides (email, schema…) ne sont jamais « corrigés » en français.
  const verificateurAnglais = nspell(dictionnaireAnglais);
  const glossaire = chargerGlossaire(options.cheminGlossaire);
  const indexGlossaire = new Map(glossaire.mots.map((m) => [m.toLowerCase(), m]));
  // Les termes du glossaire sont valides tels quels.
  for (const m of glossaire.mots) verificateur.add(m);

  const cache = new Map();

  const estValide = (mot) => verificateur.correct(mot)
    || verificateur.correct(mot.toLowerCase())
    || verificateurAnglais.correct(mot.toLowerCase())
    || indexGlossaire.has(mot.toLowerCase());

  function candidatGlossaire(mot) {
    let meilleur = null;
    let meilleureDistance = Infinity;
    let egalites = 0;
    for (const [bas, original] of indexGlossaire) {
      if (Math.abs(bas.length - mot.length) > 1) continue;
      const dist = distancePonderee(mot, bas);
      if (dist < meilleureDistance) { meilleureDistance = dist; meilleur = original; egalites = 1; }
      else if (dist === meilleureDistance) egalites += 1;
    }
    // Seuils stricts selon la longueur : les noms courts (Dani, Samo, Higa)
    // sont trop souvent de vrais mots ou des noms propres absents du glossaire.
    const seuil = mot.length >= 6 ? 1 : (mot.length === 5 ? 0.45 : 0.2);
    if (meilleur && egalites === 1 && meilleureDistance <= seuil) return meilleur;
    return null;
  }

  function candidatDictionnaire(mot) {
    // 1) confusions multi-caractères (rn/m, cl/d…) : correction si une seule variante est valide.
    const variantes = new Set();
    for (const [de, vers] of SUBSTITUTIONS_MULTI) {
      let i = mot.indexOf(de);
      while (i !== -1) {
        variantes.add(mot.slice(0, i) + vers + mot.slice(i + de.length));
        i = mot.indexOf(de, i + 1);
      }
    }
    const valides = [...variantes].filter((v) => verificateur.correct(v));
    if (valides.length === 1) return valides[0];

    // 2) accents manquants ou en trop : correction si une seule suggestion
    //    ne diffère que par les accents. Les substitutions de lettres sont
    //    volontairement exclues (ex. « potate » -> « patate » au lieu de « totale »)
    //    car sans contexte elles introduisent des erreurs ; ces mots sont signalés.
    const accents = verificateur.suggest(mot).slice(0, 12)
      .filter((suggestion) => !/\s/.test(suggestion) && sansAccents(suggestion).toLowerCase() === sansAccents(mot).toLowerCase());
    if (accents.length === 1) return accents[0];
    return null;
  }

  function corrigerMot(mot, debutDeLigne) {
    if (cache.has(mot + (debutDeLigne ? '^' : ''))) return cache.get(mot + (debutDeLigne ? '^' : ''));
    let resultat = null;
    const lettres = mot.replace(/[^A-Za-zÀ-ÿ]/g, '');
    const estSigle = lettres.length > 1 && lettres === lettres.toUpperCase();
    const commenceParMajuscule = mot[0] !== mot[0].toLowerCase();

    if (mot.length >= 4 && !/\d/.test(mot) && !estSigle && !estValide(mot)) {
      if (commenceParMajuscule && !debutDeLigne) {
        // Nom propre probable : seule une quasi-égalité avec le glossaire est acceptée.
        const g = candidatGlossaire(mot);
        if (g) resultat = appliquerCasse(mot, g);
      } else if (!commenceParMajuscule && mot.length >= 5) {
        const c = candidatDictionnaire(mot) || candidatGlossaire(mot);
        if (c) resultat = appliquerCasse(mot, c);
      } else if (commenceParMajuscule) {
        const g = candidatGlossaire(mot);
        if (g) resultat = appliquerCasse(mot, g);
      }
    }
    cache.set(mot + (debutDeLigne ? '^' : ''), resultat);
    return resultat;
  }

  // Corrige un texte entier ; renvoie { texte, corrections }.
  function corrigerTexte(texte) {
    const corrections = [];
    const suspects = new Map();
    const lignes = String(texte || '').split('\n');
    const sortie = lignes.map((ligne, numero) => {
      let premier = true;
      return ligne.replace(/[A-Za-zÀ-ÿ]+/g, (mot, position) => {
        const precedent = ligne[position - 1];
        // Les parties d'élisions (d'Essakane) sont traitées comme des mots isolés.
        const debutDeLigne = premier && (precedent === undefined);
        premier = false;
        const correction = corrigerMot(mot, debutDeLigne);
        if (correction && correction !== mot) {
          corrections.push({ avant: mot, apres: correction, ligne: numero + 1 });
          return correction;
        }
        // Mot inconnu laissé tel quel : signalé pour la relecture humaine.
        if (mot.length >= 5 && mot === mot.toLowerCase() && !estValide(mot)) {
          suspects.set(mot, (suspects.get(mot) || 0) + 1);
        }
        return mot;
      });
    });
    return { texte: sortie.join('\n'), corrections, suspects: [...suspects.keys()] };
  }

  const correcteur = { corrigerTexte, corrigerMot, estValide };
  if (!options.cheminGlossaire) correcteurPartage = correcteur;
  return correcteur;
}

module.exports = { obtenirCorrecteur, distancePonderee, chargerGlossaire };
