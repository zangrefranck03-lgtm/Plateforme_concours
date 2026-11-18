// En production, l'adresse de l'API doit être configurée : retomber en silence sur
// localhost enverrait les requêtes (et le jeton) au mauvais endroit.
const BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://localhost:3000/api');
if (import.meta.env.PROD && !BASE_URL.startsWith('https://')) {
  throw new Error("VITE_API_URL doit être une URL https en production.");
}

function recupererToken() {
  return localStorage.getItem('token');
}

async function requete(chemin, options = {}) {
  const token = recupererToken();
  const estFormulaire = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const entetes = { ...(estFormulaire ? {} : { 'Content-Type': 'application/json' }), ...options.headers };
  if (token) entetes.Authorization = `Bearer ${token}`;

  const reponse = await fetch(`${BASE_URL}${chemin}`, { ...options, headers: entetes, redirect: 'error', referrerPolicy: 'no-referrer' });
  const estJson = reponse.headers.get('content-type')?.includes('application/json');
  const corps = estJson ? await reponse.json() : null;

  if (!reponse.ok) {
    // Session révoquée / expirée / compte désactivé : on oublie le jeton local.
    if (reponse.status === 401 && token) localStorage.removeItem('token');
    const erreur = new Error(corps?.erreur || `Erreur ${reponse.status}`);
    erreur.statut = reponse.status;
    erreur.corps = corps;
    throw erreur;
  }
  return corps;
}

// Récupère un fichier binaire (ex. image d'une page) avec le jeton d'accès.
// Une balise <img> ne peut pas envoyer l'en-tête Authorization : on passe par fetch.
async function requeteBlob(chemin) {
  const token = recupererToken();
  const reponse = await fetch(`${BASE_URL}${chemin}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  });
  if (!reponse.ok) {
    if (reponse.status === 401 && token) localStorage.removeItem('token');
    const erreur = new Error(reponse.status === 404 ? 'Page introuvable' : `Erreur ${reponse.status}`);
    erreur.statut = reponse.status;
    throw erreur;
  }
  return reponse.blob();
}

export const api = {
  blob: requeteBlob,
  get: (chemin) => requete(chemin),
  post: (chemin, donnees) => requete(chemin, {
    method: 'POST',
    body: donnees instanceof FormData ? donnees : JSON.stringify(donnees)
  }),
  put: (chemin, donnees) => requete(chemin, { method: 'PUT', body: JSON.stringify(donnees) }),
  patch: (chemin, donnees) => requete(chemin, { method: 'PATCH', body: JSON.stringify(donnees) }),
  delete: (chemin) => requete(chemin, { method: 'DELETE' }),
};
