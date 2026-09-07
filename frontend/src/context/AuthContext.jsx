import { useState, useEffect } from 'react';
import { api } from '../api/client';
import { AuthContext } from './authContextObject';

export function AuthProvider({ children }) {
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(() => Boolean(localStorage.getItem('token')));

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      return;
    }
    api.get('/auth/moi')
      .then(setUtilisateur)
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setChargement(false));
  }, []);

  async function connexion(email, mot_de_passe) {
    const { utilisateur: u, token } = await api.post('/auth/connexion', { email, mot_de_passe });
    localStorage.setItem('token', token);
    setUtilisateur(u);
    return u;
  }

  async function inscription(nom_complet, email, mot_de_passe) {
    const { utilisateur: u, token } = await api.post('/auth/inscription', { nom_complet, email, mot_de_passe });
    localStorage.setItem('token', token);
    setUtilisateur(u);
    return u;
  }

  async function verifierEmail(code) {
    const r = await api.post('/auth/verifier-email', { code });
    setUtilisateur((u) => (u ? { ...u, email_verifie: true } : u));
    return r;
  }

  async function renvoyerCodeVerification() {
    return api.post('/auth/renvoyer-code-verification', {});
  }

  function deconnexion() {
    // Révoque la session côté serveur (meilleur effort) puis efface le token.
    api.post('/auth/deconnexion').catch(() => {});
    localStorage.removeItem('token');
    setUtilisateur(null);
  }

  return (
    <AuthContext.Provider value={{ utilisateur, chargement, connexion, inscription, verifierEmail, renvoyerCodeVerification, deconnexion }}>
      {children}
    </AuthContext.Provider>
  );
}
