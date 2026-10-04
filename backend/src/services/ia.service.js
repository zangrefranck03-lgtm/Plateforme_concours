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
const { normaliserEnonce } = require('./doublons.service');

function fournisseurConfigure() {
  if (process.env.IA_PROVIDER === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
    return 'anthropic';
  }
  if (process.env.IA_PROVIDER === 'deepseek' && process.env.DEEPSEEK_API_KEY) {
    return 'deepseek';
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

async function appelerDeepSeek(systeme, utilisateur) {
  const timeoutMs = Number(process.env.IA_HTTP_TIMEOUT_MS || 30000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number.isFinite(timeoutMs) ? Math.max(1000, timeoutMs) : 30000);
  let reponse;
  try {
    reponse = await fetch(process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.IA_MODELE || 'deepseek-chat',
        temperature: 0.1,
        max_tokens: 4000,
        messages: [
          { role: 'system', content: systeme },
          { role: 'user', content: utilisateur },
        ],
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Délai dépassé lors de l’appel à DeepSeek');
    throw err;
  } finally {
    clearTimeout(timeout);
  }
  if (!reponse.ok) {
    const detail = await reponse.text().catch(() => '');
    throw new Error(`Fournisseur DeepSeek : ${reponse.status} ${detail}`);
  }
  const donnees = await reponse.json();
  return donnees.choices?.[0]?.message?.content || '';
}

function limiterDocument(texte) {
  const limite = Number(process.env.IA_MAX_DOCUMENT_CHARS || 120000);
  const maxChars = Number.isFinite(limite) && limite > 1000 ? limite : 120000;
  const contenu = String(texte || '');
  return contenu.length <= maxChars
    ? contenu
    : `${contenu.slice(0, maxChars)}\n\n[Document tronqué pour respecter la limite de contexte.]`;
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
  'où choix est un objet obligatoire {"A":"...","B":"...","C":"...","D":"..."} (4 options) pour tout QCM, et vaut null uniquement hors QCM, ' +
  'reponse_correcte est "A" (ou "A,C" si plusieurs), ' +
  'difficulte vaut "facile"|"moyen"|"difficile", et type_question vaut ' +
  '"qcm"|"suite_logique"|"vocabulaire"|"calcul"|"dissertation_courte".';

// Découpe un long document en morceaux respectant les fins de ligne, pour
// rester sous la fenêtre de contexte du modèle et traiter les PDF OCR
// volumineux sans tronquer le contenu.
function decouperDocument(texte) {
  const contenu = String(texte || '').trim();
  const tailleConfig = Number(process.env.IA_CHUNK_CHARS || 40000);
  const taille = Number.isFinite(tailleConfig) && tailleConfig > 1000 ? tailleConfig : 40000;
  if (contenu.length <= taille) return [contenu];

  const blocs = contenu.split(/\n+/).filter((b) => b.trim());
  const morceaux = [];
  let courant = '';
  for (const bloc of blocs) {
    if (courant && (courant + '\n' + bloc).length > taille) {
      morceaux.push(courant);
      courant = bloc;
    } else {
      courant = courant ? `${courant}\n${bloc}` : bloc;
    }
  }
  if (courant.trim()) morceaux.push(courant);
  return morceaux;
}

// Extraction de questions depuis un texte non structuré (format libre).
// Renvoie null si aucun fournisseur n'est configuré, sinon
// { questions: [...], fournisseur: 'anthropic' | 'deepseek' }.
// Les documents longs sont traités par morceaux puis fusionnés (les
// doublons entre morceaux sont retirés).
async function extraireQuestionsIA(texte, contexte = {}, onProgression = () => {}) {
  const fournisseur = fournisseurConfigure();
  if (!fournisseur) return null;

  const systeme = 'Tu es un assistant pédagogique qui extrait des questions d\'examen depuis un document. ' +
    'Réponds UNIQUEMENT par ' + SCHEMA_JSON + '. Pour chaque QCM, recopie tous les choix lisibles dans le document et la bonne réponse ; si la réponse ou les choix sont illisibles, ignore la question. ' +
    'N\'invente jamais de contenu absent du document.';

  const morceaux = decouperDocument(texte);
  const questions = [];
  const vues = new Set();

  for (let index = 0; index < morceaux.length; index += 1) {
    onProgression(
      'ia',
      morceaux.length > 1
        ? `Extraction par IA — partie ${index + 1}/${morceaux.length}…`
        : 'Extraction par IA…',
      morceaux.length > 1 ? { pourcentage: Math.round((index / morceaux.length) * 100) } : {}
    );

    const utilisateur = `Document (partie ${index + 1}/${morceaux.length}) :\n\n${morceaux[index]}\n\n` +
      `Contexte fourni : ${JSON.stringify(contexte)}\n\n` +
      'Extrais toutes les questions de cette partie au format demandé.';

    const brut = fournisseur === 'deepseek'
      ? await appelerDeepSeek(systeme, utilisateur)
      : await appelerAnthropic(systeme, utilisateur);
    const json = extraireJSON(brut);
    if (!Array.isArray(json)) continue;

    for (const item of json) {
      const question = construireQuestion(item);
      if (!question) continue;
      const cle = normaliserEnonce(question.enonce);
      if (cle && !vues.has(cle)) {
        vues.add(cle);
        questions.push(question);
      }
    }
  }

  return { questions, fournisseur };
}

// Génération de questions ancrée sur une source de cours.
// Renvoie null si aucun fournisseur n'est configuré, sinon
// { questions: [...], fournisseur: 'anthropic' | 'deepseek' }.
async function genererQuestionsIA(contexte = {}, texteSource = null, nombre = 5) {
  const fournisseur = fournisseurConfigure();
  if (!fournisseur) return null;

  const systeme = 'Tu es un professeur qui rédige des questions d\'examen factuellement exactes. ' +
    'Réponds UNIQUEMENT par ' + SCHEMA_JSON + ' Les questions doivent être rigoureuses et vérifiables.' +
    (contexte.type_question ? ` Génère uniquement des questions de type "${contexte.type_question}".` : '');

  const theme = contexte.sous_theme || contexte.matiere || 'non précisé';
  const ancrage = texteSource
    ? `Ancre chaque question exclusivement sur le contenu suivant :\n\n${limiterDocument(texteSource)}\n\n`
    : `Aucune source fournie : appuie-toi sur le programme officiel de « ${theme} ». `;

  const utilisateur = `Thème : ${theme}.\n` +
    `Rédige ${nombre} questions de difficulté variée pour ce thème.\n\n${ancrage}`;

  const brut = fournisseur === 'deepseek'
    ? await appelerDeepSeek(systeme, utilisateur)
    : await appelerAnthropic(systeme, utilisateur);
  const json = extraireJSON(brut);
  if (!Array.isArray(json)) return { questions: [], fournisseur };
  const questions = json.map((item) => construireQuestion(item)).filter(Boolean);
  return { questions, fournisseur };
}

module.exports = { extraireQuestionsIA, genererQuestionsIA, fournisseurConfigure };
