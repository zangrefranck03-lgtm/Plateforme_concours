import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../context/useAuth';

const FORMULES = [
  { id: 'mensuel', nom: 'Mensuel', prix: '2 000 FCFA', periode: '/ mois' },
  { id: 'trimestriel', nom: 'Trimestriel', prix: '5 000 FCFA', periode: '/ 3 mois' },
  { id: 'annuel', nom: 'Annuel', prix: '18 000 FCFA', periode: '/ an' },
];

const MOYENS = [
  { id: 'orange_money', libelle: 'Orange Money', mobile: true },
  { id: 'moov_money', libelle: 'Moov Money', mobile: true },
  { id: 'mtn_money', libelle: 'MTN Mobile Money', mobile: true },
  { id: 'telecel_money', libelle: 'Telecel Money', mobile: true },
  { id: 'coris_money', libelle: 'Coris Money', mobile: true },
  { id: 'carte_bancaire', libelle: 'Carte bancaire', mobile: false },
];

// Miroir de la normalisation côté backend (utils/burkina.js) pour
// valider le numéro avant d'appeler l'API.
function normaliserTelephone(telephone) {
  const chiffres = String(telephone || '').replace(/\D/g, '');
  let local = chiffres;
  if (local.startsWith('00226')) local = local.slice(5);
  else if (local.startsWith('226')) local = local.slice(3);
  if (!/^\d{8}$/.test(local)) return null;
  return `+226${local}`;
}

export default function Abonnement() {
  const { utilisateur } = useAuth();
  const [statut, setStatut] = useState(null);
  const [formuleChoisie, setFormuleChoisie] = useState(null);
  const [moyen, setMoyen] = useState('orange_money');
  const [telephone, setTelephone] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');

  function rafraichir() {
    api.get('/abonnements/moi').then(setStatut);
  }

  useEffect(rafraichir, []);

  const moyenChoisi = MOYENS.find((m) => m.id === moyen);
  const telephoneEffectif = telephone || utilisateur?.telephone || '';
  const formule = FORMULES.find((f) => f.id === formuleChoisie);

  function choisir(id) {
    setFormuleChoisie(id);
    setMoyen('orange_money');
    setMessage('');
    setErreur('');
  }

  async function souscrire() {
    setErreur('');
    setMessage('');

    let telephoneNormalise = null;
    if (moyenChoisi.mobile) {
      telephoneNormalise = normaliserTelephone(telephoneEffectif);
      if (!telephoneNormalise) {
        setErreur('Numéro Mobile Money burkinabè invalide. Format attendu : +226XXXXXXXX');
        return;
      }
    }

    setEnCours(true);
    try {
      const abo = await api.post('/abonnements', { formule: formuleChoisie });
      await api.post('/paiements', {
        abonnement_id: abo.id,
        moyen_paiement: moyen,
        telephone_paiement: telephoneNormalise,
      });
      setMessage(
        "Paiement enregistré. Aucune passerelle Mobile Money n'est encore branchée — ton abonnement sera activé dès confirmation du paiement."
      );
      setFormuleChoisie(null);
      setTelephone('');
      rafraichir();
    } catch (err) {
      setErreur(err.message || 'Impossible de lancer le paiement');
    } finally {
      setEnCours(false);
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

      {formule ? (
        <div className="bg-white border border-encre-100 rounded-2xl p-5">
          <p className="font-display font-semibold text-encre mb-1">Finaliser l'abonnement</p>
          <p className="font-corps text-sm text-ardoise mb-5">
            {formule.nom} — {formule.prix} {formule.periode}
          </p>

          {erreur && (
            <p className="mb-4 rounded-lg bg-erreur/10 px-3 py-2 font-corps text-sm text-erreur">{erreur}</p>
          )}

          <label className="block mb-4">
            <span className="font-corps text-sm text-encre-600 font-medium">Moyen de paiement</span>
            <select
              value={moyen}
              onChange={(e) => setMoyen(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps bg-white focus:outline-none focus:ring-2 focus:ring-or"
            >
              {MOYENS.map((m) => (
                <option key={m.id} value={m.id}>{m.libelle}</option>
              ))}
            </select>
          </label>

          {moyenChoisi.mobile && (
            <label className="block mb-5">
              <span className="font-corps text-sm text-encre-600 font-medium">Numéro Mobile Money</span>
              <input
                type="tel"
                inputMode="tel"
                value={telephoneEffectif}
                onChange={(e) => setTelephone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps focus:outline-none focus:ring-2 focus:ring-or"
                placeholder="+226 70 00 00 00"
              />
            </label>
          )}

          <div className="flex gap-3">
            <button
              onClick={souscrire}
              disabled={enCours || (moyenChoisi.mobile && !telephone)}
              className="flex-1 bg-or text-encre font-corps font-semibold rounded-lg py-2.5 disabled:opacity-60"
            >
              {enCours ? 'Enregistrement...' : 'Payer'}
            </button>
            <button
              onClick={() => { setFormuleChoisie(null); setErreur(''); setMessage(''); }}
              disabled={enCours}
              className="px-4 bg-encre-100 text-encre font-corps font-semibold rounded-lg py-2.5 disabled:opacity-60"
            >
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {FORMULES.map((f) => (
            <div key={f.id} className="bg-white border border-encre-100 rounded-xl p-4 flex items-center justify-between">
              <div>
                <p className="font-display font-semibold text-encre">{f.nom}</p>
                <p className="font-corps text-sm text-ardoise">{f.prix} <span className="text-xs">{f.periode}</span></p>
              </div>
              <button
                onClick={() => choisir(f.id)}
                className="bg-or text-encre font-corps font-semibold rounded-lg px-4 py-2 text-sm"
              >
                Choisir
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
