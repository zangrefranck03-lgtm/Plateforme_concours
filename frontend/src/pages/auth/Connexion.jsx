import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { api } from '../../api/client';

export default function Connexion() {
  const { connexion } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);

  const [modeOublie, setModeOublie] = useState(false);
  const [emailOublie, setEmailOublie] = useState('');
  const [messageOublie, setMessageOublie] = useState('');
  const [erreurOublie, setErreurOublie] = useState('');
  const [enCoursOublie, setEnCoursOublie] = useState(false);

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

  async function demanderReinitialisation(e) {
    e.preventDefault();
    setErreurOublie('');
    setMessageOublie('');
    setEnCoursOublie(true);
    try {
      const r = await api.post('/auth/mot-de-passe-oublie', { email: emailOublie });
      setMessageOublie(r.message);
    } catch (err) {
      setErreurOublie(err.message || 'Demande impossible');
    } finally {
      setEnCoursOublie(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-papier">
      <div className="hidden lg:flex flex-col justify-end p-14 bg-gradient-to-br from-encre-900 to-encre-600 text-white">
        <p className="text-5xl font-extrabold leading-tight max-w-md">Prépare le concours professionnel que tu vises.</p>
        <p className="mt-4 text-encre-100">Révisions quotidiennes et examens blancs au niveau du concours choisi.</p>
      </div>
      <div className="w-full max-w-sm m-auto px-6 py-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-sceau bg-or text-encre font-display font-bold text-xl mb-4">
            SC
          </div>
          <h1 className="font-display font-semibold text-2xl text-encre">Succès Concours</h1>
          <p className="font-corps text-ardoise text-sm mt-1">Connecte-toi pour continuer tes révisions</p>
        </div>

        {modeOublie ? (
          <form onSubmit={demanderReinitialisation} className="bg-white border border-encre-100 rounded-2xl p-6">
            {erreurOublie && (
              <p className="mb-4 text-sm font-corps text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreurOublie}</p>
            )}
            {messageOublie && (
              <p className="mb-4 text-sm font-corps text-succes bg-succes/10 rounded-lg px-3 py-2">{messageOublie}</p>
            )}
            <p className="font-corps text-sm text-ardoise mb-4">
              Entre ton email : un lien de réinitialisation te sera envoyé (valable 15 minutes).
            </p>
            <label className="block mb-4">
              <span className="font-corps text-sm text-encre-600 font-medium">Email</span>
              <input
                type="email" required value={emailOublie} onChange={(e) => setEmailOublie(e.target.value)}
                className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
                placeholder="toi@exemple.com"
              />
            </label>
            <button
              type="submit" disabled={enCoursOublie}
              className="w-full bg-encre text-papier font-corps font-semibold rounded-xl py-3 hover:bg-encre-600 transition disabled:opacity-60"
            >
              {enCoursOublie ? 'Envoi...' : 'Envoyer le lien'}
            </button>
            <button
              type="button" onClick={() => { setModeOublie(false); setErreurOublie(''); setMessageOublie(''); }}
              className="w-full mt-3 font-corps text-sm text-ardoise hover:text-encre transition"
            >
              Retour à la connexion
            </button>
          </form>
        ) : (
          <form onSubmit={soumettre} className="bg-white border border-encre-100 rounded-2xl p-6">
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
            <label className="block mb-2">
              <span className="font-corps text-sm text-encre-600 font-medium">Mot de passe</span>
              <input
                type="password" required value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
                className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
                placeholder="••••••••"
              />
            </label>
            <div className="text-right mb-6">
              <button
                type="button" onClick={() => setModeOublie(true)}
                className="font-corps text-xs text-ardoise hover:text-or transition"
              >
                Mot de passe oublié ?
              </button>
            </div>
            <button
              type="submit" disabled={enCours}
              className="w-full bg-encre text-papier font-corps font-semibold rounded-xl py-3 hover:bg-encre-600 transition disabled:opacity-60"
            >
              {enCours ? 'Connexion...' : 'Se connecter'}
            </button>
          </form>
        )}

        <p className="text-center mt-6 font-corps text-sm text-ardoise">
          Pas encore de compte ? <Link to="/inscription" className="text-or-600 font-semibold">Inscris-toi</Link>
        </p>
      </div>
    </div>
  );
}
