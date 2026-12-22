import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function AbonnementsAdmin() {
  const [paiements, setPaiements] = useState(null);
  const [action, setAction] = useState(null);
  const [erreur, setErreur] = useState('');

  function rafraichir() {
    api.get('/paiements').then(setPaiements).catch((err) => {
      setErreur(err.message || 'Impossible de charger les paiements.');
    });
  }
  useEffect(rafraichir, []);

  async function confirmer(id) {
    setAction(id);
    setErreur('');
    try {
      await api.post(`/paiements/${id}/confirmer`, {});
      rafraichir();
    } catch (err) {
      setErreur(err.message || 'Impossible de confirmer le paiement.');
    } finally {
      setAction(null);
    }
  }

  async function rejeter(id) {
    if (!window.confirm('Rejeter ce paiement ?')) return;
    setAction(id);
    setErreur('');
    try {
      await api.post(`/paiements/${id}/rejeter`, {});
      rafraichir();
    } catch (err) {
      setErreur(err.message || 'Impossible de rejeter le paiement.');
    } finally {
      setAction(null);
    }
  }

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">Abonnements & paiements</h1>
      <p className="font-corps text-sm text-ardoise mb-6 max-w-2xl">
        Avant de confirmer, vérifie que l'argent est bien arrivé sur ton compte Orange Money ou Wave.
        Un message collé peut être faux.
      </p>
      {erreur && <p role="alert" className="mb-4 text-sm text-erreur">{erreur}</p>}

      {paiements === null ? <p className="font-corps text-ardoise">Chargement...</p> : (
        <div className="space-y-2 max-w-2xl">
          {paiements.length === 0 && <p className="font-corps text-ardoise">Aucun paiement enregistré.</p>}
          {paiements.map((p) => (
            <div key={p.id} className="bg-white border border-encre-100 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-corps font-medium text-encre text-sm">{p.nom_complet} — {p.email}</p>
                <p className="font-corps text-xs text-ardoise">
                  {p.montant} FCFA · {p.moyen_paiement} · {p.statut}
                  {p.telephone_paiement ? ` · ${p.telephone_paiement}` : ''}
                </p>
                {p.message_preuve && (
                  <p className="mt-2 rounded-lg bg-encre-50 p-2 text-xs break-words max-w-md">{p.message_preuve}</p>
                )}
              </div>
              {p.statut === 'en_attente' && (
                <button
                  onClick={() => confirmer(p.id)} disabled={action !== null}
                  className="bg-succes text-white font-corps text-xs font-semibold rounded-lg px-3 py-1.5 disabled:opacity-60"
                >
                  Confirmer
                </button>
              )}
              {p.statut === 'en_attente' && (
                <button onClick={() => rejeter(p.id)} disabled={action !== null} className="text-erreur text-xs font-semibold disabled:opacity-60">
                  Rejeter
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
