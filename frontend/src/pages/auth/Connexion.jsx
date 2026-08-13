import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function Connexion() {
  const { connexion } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);

  async function soumettre(e) {
    e.preventDefault();
    setErreur('');
    setEnCours(true);
    try {
      const u = await connexion(email, motDePasse);
      navigate(u.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setErreur(err.message || 'Connexion impossible');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="min-h-screen bg-encre flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-sceau bg-or text-encre font-display font-bold text-xl mb-4">
            SC
          </div>
          <h1 className="font-display font-semibold text-2xl text-papier">Succès Concours</h1>
          <p className="font-corps text-encre-100 text-sm mt-1">Connecte-toi pour continuer tes révisions</p>
        </div>

        <form onSubmit={soumettre} className="bg-papier rounded-2xl p-6 shadow-xl">
          {erreur && (
            <p className="mb-4 text-sm font-corps text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreur}</p>
          )}
          <label className="block mb-4">
            <span className="font-corps text-sm text-encre-600 font-medium">Email</span>
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
              placeholder="toi@exemple.com"
            />
          </label>
          <label className="block mb-6">
            <span className="font-corps text-sm text-encre-600 font-medium">Mot de passe</span>
            <input
              type="password" required value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
              placeholder="••••••••"
            />
          </label>
          <button
            type="submit" disabled={enCours}
            className="w-full bg-encre text-papier font-corps font-semibold rounded-lg py-2.5 hover:bg-encre-600 transition disabled:opacity-60"
          >
            {enCours ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>

        <p className="text-center mt-6 font-corps text-sm text-encre-100">
          Pas encore de compte ? <Link to="/inscription" className="text-or font-semibold">Inscris-toi</Link>
        </p>
      </div>
    </div>
  );
}
