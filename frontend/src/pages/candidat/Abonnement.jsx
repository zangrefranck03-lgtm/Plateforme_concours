import { useEffect, useState } from 'react';
import { api } from '../../api/client';

const FORMULES = [
  { id: 'mensuel', nom: 'Mensuel', prix: '2 000 FCFA', periode: '/ mois' },
  { id: 'trimestriel', nom: 'Trimestriel', prix: '5 000 FCFA', periode: '/ 3 mois' },
  { id: 'annuel', nom: 'Annuel', prix: '18 000 FCFA', periode: '/ an' },
];

export default function Abonnement() {
  const [statut, setStatut] = useState(null);
  const [enCours, setEnCours] = useState(null);
  const [message, setMessage] = useState('');

  function rafraichir() {
    api.get('/abonnements/moi').then(setStatut);
  }

  useEffect(rafraichir, []);

  async function souscrire(formule) {
    setEnCours(formule);
    setMessage('');
    try {
      const abo = await api.post('/abonnements', { formule });
      await api.post('/paiements', { abonnement_id: abo.id, moyen_paiement: 'orange_money' });
      setMessage(
        "Paiement enregistré. Aucune passerelle Mobile Money n'est encore branchée — ton abonnement sera activé manuellement pour l'instant. Contacte l'équipe pour confirmer."
      );
      rafraichir();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setEnCours(null);
    }
  }

  if (!statut) return <p className="p-6 font-corps text-ardoise">Chargement...</p>;

  return (
    <div className="px-5 py-6 space-y-6">
      <div className={`rounded-xl px-4 py-3 ${statut.actif ? 'bg-succes/10' : 'bg-encre-100'}`}>
        <p className="font-corps font-semibold text-sm text-encre">
          {statut.actif
            ? `Abonnement actif jusqu'au ${new Date(statut.abonnement.date_fin).toLocaleDateString('fr-FR')}`
            : "Aucun abonnement actif"}
        </p>
      </div>

      {message && (
        <p className="font-corps text-sm text-encre-600 bg-or-100 rounded-xl px-4 py-3">{message}</p>
      )}

      <div className="space-y-3">
        {FORMULES.map((f) => (
          <div key={f.id} className="bg-white border border-encre-100 rounded-xl p-4 flex items-center justify-between">
            <div>
              <p className="font-display font-semibold text-encre">{f.nom}</p>
              <p className="font-corps text-sm text-ardoise">{f.prix} <span className="text-xs">{f.periode}</span></p>
            </div>
            <button
              onClick={() => souscrire(f.id)} disabled={enCours === f.id}
              className="bg-or text-encre font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60"
            >
              {enCours === f.id ? '...' : 'Choisir'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
