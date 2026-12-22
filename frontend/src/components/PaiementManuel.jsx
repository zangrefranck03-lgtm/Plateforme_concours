import { useState } from 'react';
import { api } from '../api/client';

const NUMERO = '07219586';
// Lien créé dans l'application Wave Business (variable VITE_WAVE_PAYMENT_LINK)
const LIEN_WAVE = import.meta.env.VITE_WAVE_PAYMENT_LINK;
const BOUTON = 'block w-full rounded-xl px-4 py-3 text-center font-bold';

export default function PaiementManuel({ formule, montant, onEnvoye, onAnnuler }) {
  const [moyen, setMoyen] = useState('orange_money');
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  const code = `*144*10*${NUMERO}*${montant}#`;
  const orange = moyen === 'orange_money';

  async function envoyer() {
    setErreur('');
    setEnCours(true);
    try {
      const r = await api.post('/paiements/preuve', { formule: formule.id, moyen_paiement: moyen, message });
      onEnvoye(r.message);
    } catch (err) {
      setErreur(err.message || 'Envoi impossible');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="bg-white border border-encre-100 rounded-2xl p-5 md:p-6 space-y-5 max-w-xl mx-auto">
      <p className="font-display font-bold text-xl">{formule.nom} : {formule.prix}</p>

      <div className="grid grid-cols-2 gap-2">
        {[['orange_money', 'Orange Money'], ['wave_money', 'Wave']].map(([id, nom]) => (
          <button key={id} type="button" onClick={() => setMoyen(id)} aria-pressed={moyen === id}
            className={`rounded-xl border-2 py-3 font-semibold ${moyen === id ? 'border-encre bg-encre-50' : 'border-encre-100'}`}>
            {nom}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <p className="font-semibold">1. Paie {formule.prix}</p>
        {orange && (
          <a href={`tel:${code.replace('#', '%23')}`} className={`${BOUTON} bg-or text-encre`}>Payer avec Orange Money</a>
        )}
        {!orange && LIEN_WAVE && (
          <a href={LIEN_WAVE} target="_blank" rel="noreferrer" className={`${BOUTON} bg-or text-encre`}>Payer avec Wave</a>
        )}
        <p className="text-sm text-ardoise break-all">
          {orange ? 'Si le clavier ne s\u2019ouvre pas, compose : ' : 'Envoie le montant au numéro Wave : '}
          <strong className="text-encre select-all">{orange ? code : NUMERO}</strong>
        </p>
      </div>

      <label className="block space-y-2">
        <span className="font-semibold">2. Colle le message de confirmation reçu</span>
        <textarea rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)}
          className="w-full border border-encre-100 px-3 py-2 text-sm" placeholder="Colle ici le SMS ou le reçu complet" />
      </label>

      {erreur && <p role="alert" className="text-sm text-erreur bg-erreur/10 rounded-xl px-3 py-2">{erreur}</p>}

      <button type="button" onClick={envoyer} disabled={enCours || message.trim().length < 20}
        className={`${BOUTON} bg-encre text-white disabled:opacity-50`}>
        {enCours ? 'Envoi...' : 'Envoyer pour validation'}
      </button>
      <button type="button" onClick={onAnnuler} className="w-full text-sm text-ardoise">Annuler</button>
    </div>
  );
}
