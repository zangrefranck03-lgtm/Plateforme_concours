import { useEffect, useState } from 'react';
import heroImage from '../../assets/hero.png';
import { api } from '../../api/client';
import { useAuth } from '../../context/useAuth';

const FORMULES = [
  { id: 'mensuel', nom: 'Mensuel', prix: '2 000 FCFA', periode: '/ mois', accent: 'bg-[#fff1da]' },
  { id: 'trimestriel', nom: 'Trimestriel', prix: '5 000 FCFA', periode: '/ 3 mois', accent: 'bg-[#f1f7ff]' },
  { id: 'annuel', nom: 'Annuel', prix: '18 000 FCFA', periode: '/ an', accent: 'bg-[#eefaf1]' },
];

const MOYENS = [
  { id: 'orange_money', libelle: 'Orange Money', mobile: true },
  { id: 'moov_money', libelle: 'Moov Money', mobile: true },
  { id: 'wave_money', libelle: 'Wave', mobile: true },
  { id: 'telecel_money', libelle: 'Telecel Money', mobile: true },
  { id: 'coris_money', libelle: 'Coris Money', mobile: true },
  { id: 'carte_bancaire', libelle: 'Carte bancaire', mobile: false },
];

const BENEFICES = [
  'Exercices illimités',
  'Examens blancs réalistes',
  'Suivi de progression',
  'Accès instantané après paiement',
];

const METHODES = [
  { id: 'orange_money', libelle: 'Orange Money', couleur: 'bg-[#ffb703] text-[#1b1b1b]' },
  { id: 'moov_money', libelle: 'Moov', couleur: 'bg-[#1d4ed8] text-white' },
  { id: 'wave_money', libelle: 'Wave', couleur: 'bg-[#06b6d4] text-white' },
  { id: 'carte_bancaire', libelle: 'Carte', couleur: 'bg-[#111827] text-white' },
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
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="overflow-hidden rounded-[28px] border border-[#F0D9A4]/70 bg-white shadow-[0_18px_45px_rgba(24,36,64,0.08)]">
          <div className="grid lg:grid-cols-[1.25fr_0.75fr]">
            <div className="relative min-h-[280px]">
              <img src={heroImage} alt="Étudiants préparant un concours" className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#1d2940]/80 via-[#1d2940]/35 to-transparent" />
              <div className="absolute left-5 right-5 bottom-5 text-papier">
                <p className="mb-2 inline-flex rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] backdrop-blur-sm">
                  Accès premium
                </p>
                <h1 className="font-display text-2xl font-semibold md:text-4xl">Passe ton concours avec plus de confiance</h1>
              </div>
            </div>

            <div className="flex flex-col justify-center bg-[#fffaf1] p-6 md:p-8">
              <div className={`mb-5 inline-flex w-fit items-center rounded-full px-3 py-1.5 text-xs font-semibold ${statut.actif ? 'bg-emerald-100 text-emerald-700' : 'bg-[#f2e5cd] text-[#5d4a2a]'}`}>
                {statut.actif ? 'Abonnement actif' : 'Aucun abonnement actif'}
              </div>

              <p className="font-display text-2xl font-semibold text-encre">Booste ta préparation</p>
              <p className="mt-3 font-corps text-sm leading-6 text-ardoise">
                Bénéficie d’exercices ciblés, d’examens blancs, de révisions intelligentes et d’un accompagnement pour progresser chaque semaine.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {METHODES.map((methode) => (
                  <span key={methode.id} className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${methode.couleur}`}>
                    {methode.libelle}
                  </span>
                ))}
              </div>

              <div className="mt-5 space-y-3">
                {BENEFICES.map((benefice) => (
                  <div key={benefice} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 shadow-sm ring-1 ring-[#f0d9a4]">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-or text-sm">✓</span>
                    <span className="font-corps text-sm font-medium text-encre">{benefice}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className={`rounded-xl px-4 py-3 ${statut.actif ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-[#f4efe8] text-encre ring-1 ring-[#e9ddc7]'}`}>
          <p className="font-corps font-semibold text-sm">
            {statut.actif
              ? `Abonnement actif jusqu’au ${new Date(statut.abonnement.date_fin).toLocaleDateString('fr-FR')}`
              : 'Choisis un plan pour activer ton accès maintenant.'}
          </p>
        </div>

        {message && (
          <p className="font-corps text-sm text-encre-600 bg-or-100 rounded-xl px-4 py-3 ring-1 ring-[#f1d08c]">{message}</p>
        )}

        {!formule ? (
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="font-display text-2xl font-semibold text-encre">Choisis ton abonnement</p>
                <p className="font-corps text-sm text-ardoise">Paiement sécurisé, simple et rapide</p>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-encre ring-1 ring-[#e8e0d5]">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Mobile Money BF
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {FORMULES.map((f) => (
                <div key={f.id} className={`rounded-[24px] border bg-white p-5 shadow-sm ring-1 ring-[#efe6dc] ${f.accent}`}>
                  <div className="mb-5 flex items-center justify-between">
                    <p className="font-display text-xl font-semibold text-encre">{f.nom}</p>
                    <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-ardoise">
                      Populaire
                    </span>
                  </div>

                  <div className="mb-4">
                    <span className="font-display text-3xl font-semibold text-encre">{f.prix}</span>
                    <span className="ml-2 font-corps text-sm text-ardoise">{f.periode}</span>
                  </div>

                  <ul className="space-y-2 text-sm text-ardoise">
                    <li className="flex items-center gap-2"><span className="text-or">•</span> Révisions illimitées</li>
                    <li className="flex items-center gap-2"><span className="text-or">•</span> Examens blancs</li>
                    <li className="flex items-center gap-2"><span className="text-or">•</span> Suivi de progression</li>
                  </ul>

                  <button
                    onClick={() => choisir(f.id)}
                    className="mt-6 w-full rounded-xl bg-encre px-4 py-3 font-corps font-semibold text-papier transition hover:bg-encre-600"
                  >
                    Choisir {f.nom}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[28px] border border-[#f0d9a4] bg-white shadow-[0_12px_30px_rgba(33,42,62,0.06)]">
            <div className="bg-[#fffaf1] px-5 py-4 md:px-6">
              <p className="font-display text-2xl font-semibold text-encre">Finaliser l’abonnement</p>
              <p className="mt-1 font-corps text-sm text-ardoise">
                {formule.nom} — {formule.prix} {formule.periode}
              </p>
            </div>

            <div className="p-5 md:p-6">
              {erreur && (
                <p className="mb-4 rounded-xl bg-[#fde8e8] px-3 py-2 font-corps text-sm text-[#a33a3a]">{erreur}</p>
              )}

              <label className="block mb-4">
                <span className="font-corps text-sm text-encre-600 font-medium">Moyen de paiement</span>
                <select
                  value={moyen}
                  onChange={(e) => setMoyen(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#ebdfcf] bg-white px-3 py-3 font-corps text-encre focus:outline-none focus:ring-2 focus:ring-or"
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
                    className="mt-1 w-full rounded-xl border border-[#ebdfcf] bg-white px-3 py-3 font-corps text-encre focus:outline-none focus:ring-2 focus:ring-or"
                    placeholder="+226 70 00 00 00"
                  />
                </label>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  onClick={souscrire}
                  disabled={enCours || (moyenChoisi.mobile && !telephoneEffectif)}
                  className="flex-1 rounded-xl bg-or px-4 py-3 font-corps font-semibold text-encre transition hover:brightness-95 disabled:opacity-60"
                >
                  {enCours ? 'Enregistrement...' : 'Payer maintenant'}
                </button>
                <button
                  onClick={() => { setFormuleChoisie(null); setErreur(''); setMessage(''); }}
                  disabled={enCours}
                  className="rounded-xl bg-encre-100 px-4 py-3 font-corps font-semibold text-encre transition hover:bg-[#e7dfd4] disabled:opacity-60"
                >
                  Annuler
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
