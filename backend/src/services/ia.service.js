// Fournisseur IA pluggable pour :
//   1. l'extraction de questions depuis un texte non structuré ;
//   2. la génération de questions ancrée sur une source de cours.
//
// Aucun appel n'est effectué tant qu'un fournisseur réel n'est pas
// configuré : les fonctions renvoient null, et les contrôleurs répondent
// 501 pour signaler que la clé est manquante. Le coût d'usage quotidien
// reste donc nul (principe directeur : l'IA n'intervient qu'à la
// construction/enrichissement de la banque, jamais en révision).
const { construireQuestion } = require('./parseur.service');

function fournisseurConfigure() {
  if (process.env.IA_PROVIDER === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    return 'anthropic';
  }
  return null;
}

async function appelerAnthropic(systeme, utilisateur) {
  const timeoutMs = Number(process.env.IA_HTTP_TIMEOUT_MS || 30000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number.isFinite(timeoutMs) ? Math.max(1000, timeoutMs) : 30000);
  let reponse;
  try {
    reponse = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.IA_MODELE || 'claude-haiku-4-5-20251001',
        max_tokens: 4000,
        system: systeme,
        messages: [{ role: 'user', content: utilisateur }],
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Délai dépassé lors de l’appel au fournisseur IA');
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  if (!reponse.ok) {
    const detail = await reponse.text().catch(() => '');
    throw new Error(`Fournisseur IA : ${reponse.status} ${detail}`);
  }
  const donnees = await reponse.json();
  return (donnees.content?.[0]?.text) || '';
}

// Extrait le premier objet/tableau JSON d'une réponse de modèle, même si
// celle-ci est entourée de texte explicatif ou de blocs de code.
function extraireJSON(texte) {
  const brut = String(texte || '').trim();
  const debutTab = brut.indexOf('[');
  const debutObj = brut.indexOf('{');

  let debut = -1;
  let fermeture = '';
  if (debutTab !== -1 && (debutObj === -1 || debutTab < debutObj)) {
    debut = debutTab;
    fermeture = ']';
  } else if (debutObj !== -1) {
    debut = debutObj;
    fermeture = '}';
  }
  if (debut === -1) return null;

  const fin = brut.lastIndexOf(fermeture);
  if (fin <= debut) return null;

  try {
    return JSON.parse(brut.slice(debut, fin + 1));
  } catch {
    return null;
  }
}

const SCHEMA_JSON = 'un tableau JSON d\'objets { enonce, choix, reponse_correcte, explication, difficulte, type_question } ' +
  'où choix vaut null hors QCM, reponse_correcte est "A" (ou "A,C" si plusieurs), ' +
  'difficulte vaut "facile"|"moyen"|"difficile", et type_question vaut ' +
  '"qcm"|"suite_logique"|"vocabulaire"|"calcul"|"dissertation_courte".';

// Extraction de questions depuis un texte non structuré (format libre).
// Renvoie null si aucun fournisseur n'est configuré, sinon un tableau.
async function extraireQuestionsIA(texte, contexte = {}) {
  if (fournisseurConfigure() !== 'anthropic') return null;

  const systeme = 'Tu es un assistant pédagogique qui extrait des questions d\'examen depuis un document. ' +
    'Réponds UNIQUEMENT par ' + SCHEMA_JSON + ' N\'invente jamais de contenu absent du document.';
  const utilisateur = `Document :\n\n${texte}\n\n` +
    `Contexte fourni : ${JSON.stringify(contexte)}\n\n` +
    'Extrais toutes les questions du document au format demandé.';

  const brut = await appelerAnthropic(systeme, utilisateur);
  const json = extraireJSON(brut);
  if (!Array.isArray(json)) return [];
  return json.map((item) => construireQuestion(item)).filter(Boolean);
}

// Génération de questions ancrée sur une source de cours.
// Renvoie null si aucun fournisseur n'est configuré, sinon un tableau.
async function genererQuestionsIA(contexte = {}, texteSource = null, nombre = 5) {
  if (fournisseurConfigure() !== 'anthropic') return null;

  const systeme = 'Tu es un professeur qui rédige des questions d\'examen factuellement exactes. ' +
    'Réponds UNIQUEMENT par ' + SCHEMA_JSON + ' Les questions doivent être rigoureuses et vérifiables.';

  const ancrage = texteSource
    ? `Ancre chaque question exclusivement sur le contenu suivant :\n\n${texteSource}\n\n`
    : 'Aucune source fournie : appuie-toi sur le programme officiel du sous-thème. ';

  const utilisateur = `Sous-thème : ${contexte.sous_theme || 'non précisé'}.\n` +
    `Rédige ${nombre} questions de difficulté variée pour ce sous-thème.\n\n${ancrage}`;

  const brut = await appelerAnthropic(systeme, utilisateur);
  const json = extraireJSON(brut);
  if (!Array.isArray(json)) return [];
  return json.map((item) => construireQuestion(item)).filter(Boolean);
}

module.exports = { extraireQuestionsIA, genererQuestionsIA, fournisseurConfigure };
