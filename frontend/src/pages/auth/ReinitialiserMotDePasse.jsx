import { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../../api/client';

export default function ReinitialiserMotDePasse() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const jeton = params.get('jeton') || '';
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [enCours, setEnCours] = useState(false);

  async function soumettre(e) {
    e.preventDefault();
    setErreur('');
    setMessage('');
    if (motDePasse !== confirmation) {
      setErreur('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setEnCours(true);
    try {
      const r = await api.post('/auth/reinitialiser-mot-de-passe', { jeton, nouveau_mot_de_passe: motDePasse });
      setMessage(r.message);
      setTimeout(() => navigate('/connexion'), 2500);
    } catch (err) {
      setErreur(err.message || 'Réinitialisation impossible');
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
          <h1 className="font-display font-semibold text-2xl text-papier">Nouveau mot de passe</h1>
          <p className="font-corps text-encre-100 text-sm mt-1">Choisis un nouveau mot de passe pour ton compte</p>
        </div>

        <form onSubmit={soumettre} className="bg-papier rounded-2xl p-6 shadow-xl space-y-4">
          {!jeton && (
            <p className="font-corps text-sm text-erreur bg-erreur/10 rounded-lg px-3 py-2">
              Lien invalide : aucun jeton de réinitialisation fourni.
            </p>
          )}
          {erreur && (
            <p className="font-corps text-sm text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreur}</p>
          )}
          {message && (
            <p className="font-corps text-sm text-succes bg-succes/10 rounded-lg px-3 py-2">{message}</p>
          )}

          <label className="block">
            <span className="font-corps text-sm text-encre-600 font-medium">Nouveau mot de passe</span>
            <input
              type="password" required value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
              placeholder="8 caractères min., lettre + chiffre"
            />
          </label>
          <label className="block">
            <span className="font-corps text-sm text-encre-600 font-medium">Confirmation</span>
            <input
              type="password" required value={confirmation} onChange={(e) => setConfirmation(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
              placeholder="••••••••"
            />
          </label>
          <button
            type="submit" disabled={enCours || !jeton}
            className="w-full bg-encre text-papier font-corps font-semibold rounded-lg py-2.5 hover:bg-encre-600 transition disabled:opacity-60"
          >
            {enCours ? 'Enregistrement...' : 'Réinitialiser'}
          </button>
        </form>

        <p className="text-center mt-6 font-corps text-sm text-encre-100">
          <Link to="/connexion" className="text-or font-semibold">Retour à la connexion</Link>
        </p>
      </div>
    </div>
  );
}
