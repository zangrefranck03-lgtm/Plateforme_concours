import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function AbonnementsAdmin() {
  const [paiements, setPaiements] = useState(null);
  const [action, setAction] = useState(null);

  function rafraichir() {
    api.get('/paiements').then(setPaiements);
  }
  useEffect(rafraichir, []);

  async function confirmer(id) {
    setAction(id);
    try {
      await api.post(`/paiements/${id}/confirmer`, {});
      rafraichir();
    } finally {
      setAction(null);
    }
  }

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">Abonnements & paiements</h1>
      <p className="font-corps text-sm text-ardoise mb-6 max-w-2xl">
        Aucune passerelle Mobile Money n'est encore branchée — confirme les paiements manuellement
        ici en attendant les identifiants d'un opérateur.
      </p>

      {paiements === null ? <p className="font-corps text-ardoise">Chargement...</p> : (
        <div className="space-y-2 max-w-2xl">
          {paiements.length === 0 && <p className="font-corps text-ardoise">Aucun paiement enregistré.</p>}
          {paiements.map((p) => (
            <div key={p.id} className="bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center justify-between">
              <div>
                <p className="font-corps font-medium text-encre text-sm">{p.nom_complet} — {p.email}</p>
                <p className="font-corps text-xs text-ardoise">
                  {p.montant} FCFA · {p.moyen_paiement} · {p.statut}
                  {p.telephone_paiement ? ` · ${p.telephone_paiement}` : ''}
                </p>
              </div>
              {p.statut === 'en_attente' && (
                <button
                  onClick={() => confirmer(p.id)} disabled={action === p.id}
                  className="bg-succes text-white font-corps text-xs font-semibold rounded-lg px-3 py-1.5 disabled:opacity-60"
                >
                  Confirmer
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
