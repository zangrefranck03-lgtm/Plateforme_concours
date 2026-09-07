import { useState } from 'react';
import { useAuth } from '../context/useAuth';

export default function VerificationEmail({ email, onVerifie }) {
  const { verifierEmail, renvoyerCodeVerification } = useAuth();
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');
  const [message, setMessage] = useState('');
  const [enCours, setEnCours] = useState(false);

  async function verifier(e) {
    e.preventDefault();
    setErreur('');
    setMessage('');
    if (!/^\d{6}$/.test(code.trim())) {
      setErreur('Entre les 6 chiffres du code reçu par email.');
      return;
    }
    setEnCours(true);
    try {
      await verifierEmail(code.trim());
      if (onVerifie) onVerifie();
    } catch (err) {
      setErreur(err.message || 'Vérification impossible');
    } finally {
      setEnCours(false);
    }
  }

  async function renvoyer() {
    setErreur('');
    setMessage('');
    setEnCours(true);
    try {
      const r = await renvoyerCodeVerification();
      setMessage(r.message || 'Code renvoyé.');
    } catch (err) {
      setErreur(err.message || 'Envoi impossible');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <form onSubmit={verifier} className="space-y-3">
      <p className="font-corps text-sm text-encre-600">
        Un code à 6 chiffres a été envoyé à <span className="font-semibold text-encre">{email}</span>.
        Il expire dans 10 minutes.
      </p>
      {message && <p className="rounded-lg bg-succes/10 px-3 py-2 font-corps text-sm text-succes">{message}</p>}
      {erreur && <p className="rounded-lg bg-erreur/10 px-3 py-2 font-corps text-sm text-erreur">{erreur}</p>}
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        inputMode="numeric"
        maxLength={6}
        placeholder="123456"
        autoFocus
        className="w-full rounded-lg border border-encre-100 px-3 py-2 font-donnee text-center text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-or"
      />
      <button
        type="submit"
        disabled={enCours}
        className="w-full bg-encre text-papier font-corps font-semibold rounded-lg py-2.5 disabled:opacity-60"
      >
        {enCours ? 'Vérification...' : "Vérifier mon email"}
      </button>
      <button
        type="button"
        onClick={renvoyer}
        disabled={enCours}
        className="w-full font-corps text-sm text-or font-semibold disabled:opacity-60"
      >
        Renvoyer le code
      </button>
    </form>
  );
}
