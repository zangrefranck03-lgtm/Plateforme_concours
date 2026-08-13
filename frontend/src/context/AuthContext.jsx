import { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      setChargement(false);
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

  function deconnexion() {
    localStorage.removeItem('token');
    setUtilisateur(null);
  }

  return (
    <AuthContext.Provider value={{ utilisateur, chargement, connexion, inscription, deconnexion }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
