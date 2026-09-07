import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import VerificationEmail from '../../components/VerificationEmail';

export default function Inscription() {
  const { inscription } = useAuth();
  const navigate = useNavigate();
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [compteCree, setCompteCree] = useState(null);

  async function soumettre(e) {
    e.preventDefault();
    setErreur('');
    if (!/[a-zA-Z]/.test(motDePasse) || !/[0-9]/.test(motDePasse)) {
      setErreur('Le mot de passe doit contenir au moins une lettre et un chiffre');
      return;
    }
    if (motDePasse !== confirmation) {
      setErreur('Les mots de passe ne correspondent pas');
      return;
    }
    setEnCours(true);
    try {
      const compte = await inscription(nom, email, motDePasse);
      setCompteCree(compte);
    } catch (err) {
      setErreur(err.message || 'Inscription impossible');
    } finally {
      setEnCours(false);
    }
  }

  if (compteCree) {
    return (
      <div className="min-h-screen bg-encre flex items-center justify-center px-6">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-sceau bg-or text-encre font-display font-bold text-xl mb-4">
              SC
            </div>
            <h1 className="font-display font-semibold text-2xl text-papier">Vérifie ton email</h1>
            <p className="font-corps text-encre-100 text-sm mt-1">Dernière étape avant de commencer</p>
          </div>
          <div className="bg-papier rounded-2xl p-6 shadow-xl">
            <VerificationEmail email={compteCree.email} onVerifie={() => navigate('/')} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-encre flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-sceau bg-or text-encre font-display font-bold text-xl mb-4">
            SC
          </div>
          <h1 className="font-display font-semibold text-2xl text-papier">Crée ton compte</h1>
          <p className="font-corps text-encre-100 text-sm mt-1">Commence à préparer ton concours dès aujourd'hui</p>
        </div>

        <form onSubmit={soumettre} className="bg-papier rounded-2xl p-6 shadow-xl">
          {erreur && (
            <p className="mb-4 text-sm font-corps text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreur}</p>
          )}
          <label className="block mb-4">
            <span className="font-corps text-sm text-encre-600 font-medium">Nom complet</span>
            <input
              required value={nom} onChange={(e) => setNom(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
              placeholder="Ton nom"
            />
          </label>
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
              type="password" required minLength={8} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
              placeholder="8 caractères, lettre et chiffre"
            />
          </label>
          <label className="block mb-6">
            <span className="font-corps text-sm text-encre-600 font-medium">Confirmer le mot de passe</span>
            <input
              type="password" required minLength={8} value={confirmation} onChange={(e) => setConfirmation(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
              placeholder="Retape ton mot de passe"
            />
          </label>
          <button
            type="submit" disabled={enCours}
            className="w-full bg-encre text-papier font-corps font-semibold rounded-lg py-2.5 hover:bg-encre-600 transition disabled:opacity-60"
          >
            {enCours ? 'Création...' : 'Créer mon compte'}
          </button>
        </form>

        <p className="text-center mt-6 font-corps text-sm text-encre-100">
          Déjà inscrit ? <Link to="/connexion" className="text-or font-semibold">Connecte-toi</Link>
        </p>
      </div>
    </div>
  );
}
