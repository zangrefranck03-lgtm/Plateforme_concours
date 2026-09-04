const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

function recupererToken() {
  return localStorage.getItem('token');
}

async function requete(chemin, options = {}) {
  const token = recupererToken();
  const estFormulaire = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const entetes = { ...(estFormulaire ? {} : { 'Content-Type': 'application/json' }), ...options.headers };
  if (token) entetes.Authorization = `Bearer ${token}`;

  const reponse = await fetch(`${BASE_URL}${chemin}`, { ...options, headers: entetes });
  const estJson = reponse.headers.get('content-type')?.includes('application/json');
  const corps = estJson ? await reponse.json() : null;

  if (!reponse.ok) {
    const erreur = new Error(corps?.erreur || `Erreur ${reponse.status}`);
    erreur.statut = reponse.status;
    erreur.corps = corps;
    throw erreur;
  }
  return corps;
}

export const api = {
  get: (chemin) => requete(chemin),
  post: (chemin, donnees) => requete(chemin, {
    method: 'POST',
    body: donnees instanceof FormData ? donnees : JSON.stringify(donnees)
  }),
  put: (chemin, donnees) => requete(chemin, { method: 'PUT', body: JSON.stringify(donnees) }),
  patch: (chemin, donnees) => requete(chemin, { method: 'PATCH', body: JSON.stringify(donnees) }),
  delete: (chemin) => requete(chemin, { method: 'DELETE' }),
};
