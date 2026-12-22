import { useEffect, useState } from 'react';
import { useAuth } from '../../context/useAuth';
import { api } from '../../api/client';

export default function Profil() {
  const { utilisateur, deconnexion } = useAuth();
  const [gami, setGami] = useState(null);
  const [abonnement, setAbonnement] = useState(null);
  const [catalogueBadges, setCatalogueBadges] = useState(null);
  const [mesBadges, setMesBadges] = useState(null);
  const [niveaux, setNiveaux] = useState([]);
  const [objectif, setObjectif] = useState(null);
  const [editionObjectif, setEditionObjectif] = useState(false);
  const [formObjectif, setFormObjectif] = useState({ niveau_id: '', date_examen: '' });
  const [enregistrement, setEnregistrement] = useState(false);
  const [formMdp, setFormMdp] = useState({ actuel: '', nouveau: '', confirmation: '' });
  const [enCoursMdp, setEnCoursMdp] = useState(false);
  const [messageMdp, setMessageMdp] = useState('');
  const [erreurMdp, setErreurMdp] = useState('');

  function rafraichirObjectif() {
    api.get('/objectif/moi').then((o) => {
      setObjectif(o);
      if (o) setFormObjectif({ niveau_id: String(o.niveau_id), date_examen: o.date_examen ? o.date_examen.slice(0, 10) : '' });
    });
  }

  useEffect(() => {
    api.get('/gamification/moi').then(setGami);
    api.get('/abonnements/moi').then(setAbonnement);
    api.get('/badges').then(setCatalogueBadges);
    api.get('/badges/moi').then(setMesBadges);
    api.get('/niveaux').then(setNiveaux);
    rafraichirObjectif();
  }, []);

  async function enregistrerObjectif(e) {
    e.preventDefault();
    setEnregistrement(true);
    try {
      await api.put('/objectif', {
        niveau_id: Number(formObjectif.niveau_id),
        date_examen: formObjectif.date_examen || undefined,
      });
      rafraichirObjectif();
      setEditionObjectif(false);
    } finally {
      setEnregistrement(false);
    }
  }

  async function changerMotDePasse(e) {
    e.preventDefault();
    setErreurMdp('');
    setMessageMdp('');
    if (formMdp.nouveau !== formMdp.confirmation) {
      setErreurMdp('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setEnCoursMdp(true);
    try {
      const r = await api.post('/auth/changer-mot-de-passe', {
        mot_de_passe_actuel: formMdp.actuel,
        nouveau_mot_de_passe: formMdp.nouveau,
      });
      setMessageMdp(r.message);
      setFormMdp({ actuel: '', nouveau: '', confirmation: '' });
    } catch (err) {
      setErreurMdp(err.message || 'Modification impossible');
    } finally {
      setEnCoursMdp(false);
    }
  }

  const pourcentageNiveau = gami ? Math.round((gami.xp_dans_niveau / gami.xp_pour_niveau_suivant) * 100) : 0;
  const codesObtenus = new Set((mesBadges || []).map((b) => b.code));

  return (
    <div className="px-5 py-6 space-y-6">
      <div className="flex items-center gap-4">
        <div className="w-16 h-16 rounded-sceau bg-or text-encre font-display font-bold text-xl flex items-center justify-center">
          {(utilisateur?.nom_complet || '?').charAt(0).toUpperCase()}
        </div>
        <div>
          <p className="font-display font-semibold text-lg text-encre">{utilisateur?.nom_complet}</p>
          <p className="font-corps text-sm text-ardoise">{utilisateur?.email}</p>
        </div>
      </div>

      {gami && (
        <div className="bg-white border border-encre-100 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="font-corps font-semibold text-encre text-sm">Niveau {gami.niveau}</p>
            <p className="font-corps text-xs text-ardoise">{gami.xp_dans_niveau} / {gami.xp_pour_niveau_suivant} XP</p>
          </div>
          <div className="h-2 bg-encre-100 rounded-full overflow-hidden">
            <div className="h-full bg-or transition-all" style={{ width: `${pourcentageNiveau}%` }} />
          </div>
          <div className="flex gap-4 mt-3 font-corps text-sm text-ardoise">
            <span>⭐ {gami.xp_total} XP total</span>
            <span>🔥 {gami.serie_jours_consecutifs} jours</span>
          </div>
        </div>
      )}

      {/* Objectif concours */}
      <div className="bg-white border border-encre-100 rounded-xl p-4">
        <div className="flex items-center justify-between mb-1">
          <p className="font-corps font-semibold text-encre text-sm">🎯 Mon objectif</p>
          <button onClick={() => setEditionObjectif((v) => !v)} className="font-corps text-xs text-or font-semibold">
            {objectif ? 'Modifier' : 'Définir'}
          </button>
        </div>

        {!editionObjectif && (
          objectif ? (
            <div>
              <p className="font-corps text-sm text-ardoise">{objectif.niveau_nom}</p>
              {objectif.jours_restants !== undefined && (
                <p className="font-donnee font-semibold text-encre text-lg mt-1">
                  {objectif.jours_restants >= 0 ? `${objectif.jours_restants} jours restants` : "Date d'examen passée"}
                </p>
              )}
            </div>
          ) : (
            <p className="font-corps text-sm text-ardoise">Aucun objectif défini pour l'instant.</p>
          )
        )}

        {editionObjectif && (
          <form onSubmit={enregistrerObjectif} className="mt-2 space-y-3">
            <select
              required value={formObjectif.niveau_id}
              onChange={(e) => setFormObjectif((f) => ({ ...f, niveau_id: e.target.value }))}
              className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
            >
              <option value="">Choisis le niveau du concours visé</option>
              {niveaux.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
            </select>
            <input
              type="date" value={formObjectif.date_examen}
              onChange={(e) => setFormObjectif((f) => ({ ...f, date_examen: e.target.value }))}
              className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
            />
            <button
              type="submit" disabled={enregistrement}
              className="w-full bg-encre text-papier font-corps font-semibold rounded-lg py-2 text-sm disabled:opacity-60"
            >
              {enregistrement ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </form>
        )}
      </div>

      {/* Badges */}
      <div>
        <p className="font-corps font-semibold text-encre text-sm mb-3">🏅 Badges</p>
        <div className="grid grid-cols-4 gap-3">
          {catalogueBadges?.map((b) => {
            const obtenu = codesObtenus.has(b.code);
            return (
              <div key={b.code} className="flex flex-col items-center text-center">
                <div className={`w-14 h-14 rounded-sceau flex items-center justify-center text-2xl ${obtenu ? 'bg-or-100' : 'bg-encre-100 grayscale opacity-40'}`}>
                  {b.icone}
                </div>
                <p className="font-corps text-[10px] text-ardoise mt-1 leading-tight">{b.nom}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-encre-100 rounded-xl p-4">
        <p className="font-corps font-semibold text-encre text-sm mb-1">Abonnement</p>
        <p className="font-corps text-sm text-ardoise">
          {abonnement?.actif
            ? `Actif jusqu'au ${new Date(abonnement.abonnement.date_fin).toLocaleDateString('fr-FR')}`
            : 'Aucun abonnement actif'}
        </p>
      </div>

      <div className="bg-white border border-encre-100 rounded-xl p-4 space-y-3">
        <p className="font-corps font-semibold text-encre text-sm">🔒 Changer de mot de passe</p>
        {messageMdp && (
          <p className="font-corps text-sm text-succes bg-succes/10 rounded-lg px-3 py-2">{messageMdp}</p>
        )}
        {erreurMdp && (
          <p className="font-corps text-sm text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreurMdp}</p>
        )}
        <form onSubmit={changerMotDePasse} className="space-y-3">
          <input type="password" required placeholder="Mot de passe actuel" value={formMdp.actuel}
            onChange={(e) => setFormMdp((f) => ({ ...f, actuel: e.target.value }))}
            className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
          <input type="password" required placeholder="Nouveau mot de passe" value={formMdp.nouveau}
            onChange={(e) => setFormMdp((f) => ({ ...f, nouveau: e.target.value }))}
            className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
          <input type="password" required placeholder="Confirme le nouveau mot de passe" value={formMdp.confirmation}
            onChange={(e) => setFormMdp((f) => ({ ...f, confirmation: e.target.value }))}
            className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
          <button type="submit" disabled={enCoursMdp}
            className="w-full bg-encre text-papier font-corps font-semibold rounded-lg py-2 text-sm disabled:opacity-60">
            {enCoursMdp ? 'Modification...' : 'Mettre à jour'}
          </button>
        </form>
      </div>

      <button
        onClick={deconnexion}
        className="w-full font-corps font-semibold text-erreur border border-erreur/30 rounded-lg py-2.5"
      >
        Se déconnecter
      </button>
    </div>
  );
}
