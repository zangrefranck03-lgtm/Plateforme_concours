import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Star, GraduationCap, Target, ArrowRight, FileText } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/useAuth';
import { styleMatiere } from '../../utils/matieres';
import Etoiles from '../../components/Etoiles';
import VerificationEmail from '../../components/VerificationEmail';

function premierPrenom(nomComplet) {
  return (nomComplet || '').trim().split(' ')[0];
}

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
}

export default function DashboardCandidat() {
  const { utilisateur } = useAuth();
  const [gami, setGami] = useState(null);
  const [dues, setDues] = useState(null);
  const [matieres, setMatieres] = useState(null);
  const [abonnement, setAbonnement] = useState(null);
  const [objectif, setObjectif] = useState(null);
  const [examens, setExamens] = useState(null);

  useEffect(() => {
    api.get('/gamification/moi').then(setGami);
    api.get('/revisions/statistiques').then((s) => setDues(Number(s.nb_dues_aujourdhui)));
    api.get('/revisions/matieres').then(setMatieres);
    api.get('/abonnements/moi').then(setAbonnement);
    api.get('/objectif/moi').then(setObjectif);
    api.get('/examens/moi').then(setExamens);
  }, []);

  const objectifJour = 15; // nombre de questions visées par jour, fixe pour l'instant
  const dejaFaitesAujourdhui = gami?.actif_aujourdhui ? Math.min(objectifJour, dues === 0 ? objectifJour : objectifJour - (dues || 0)) : 0;
  const pourcentageJour = gami ? Math.max(0, Math.min(100, Math.round((dejaFaitesAujourdhui / objectifJour) * 100))) : 0;
  const examensTermines = (examens || []).filter((e) => e.statut === 'termine');
  const meilleurExamen = examensTermines.reduce(
    (meilleur, e) => {
      const ratio = e.bareme ? Number(e.note) / Number(e.bareme) : 0;
      return ratio > meilleur.ratio ? { ...e, ratio } : meilleur;
    },
    { ratio: -1 }
  );

  return (
    <div className="px-5 py-6 md:py-10 space-y-6">
      <div>
        <h1 className="font-display font-semibold text-3xl text-encre">
          Bonjour {premierPrenom(utilisateur?.nom_complet)}
        </h1>
        <p className="font-corps text-ardoise text-sm mt-0.5 capitalize">
          {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>

      {utilisateur && utilisateur.email_verifie === false && (
        <div className="bg-or-100 border border-or/30 rounded-2xl p-4">
          <p className="font-corps text-sm font-semibold text-encre mb-3">
            Vérifie ton adresse email pour accéder aux révisions et examens blancs.
          </p>
          <VerificationEmail email={utilisateur.email} />
        </div>
      )}

      <Link to="/revisions" className="block bg-gradient-to-br from-encre to-encre-600 rounded-2xl p-6 shadow-lg hover:shadow-xl transition">
        <p className="font-corps text-sm text-or font-semibold flex items-center gap-1.5">
          <Target size={14} />
          Objectif du jour
        </p>
        <p className="font-display font-semibold text-3xl text-white mt-2">
          {dues > 0 ? `${dues} question${dues > 1 ? 's' : ''}` : 'Nouvelles questions'}
        </p>
        <div className="h-2 bg-encre-400 rounded-full overflow-hidden mt-3">
          <div className="h-full bg-or transition-all" style={{ width: `${pourcentageJour}%` }} />
        </div>
        <p className="font-corps mt-5 inline-flex items-center gap-2 bg-or text-encre rounded-xl px-5 py-3 text-sm font-bold">
          Commencer la révision
          <ArrowRight size={16} />
        </p>
      </Link>

      <div className="flex gap-3">
        <div className="flex-1 bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center gap-2">
          <Flame size={22} className="text-or shrink-0" />
          <div>
            <p className="font-donnee font-semibold text-encre leading-none">{gami?.serie_jours_consecutifs ?? '—'}</p>
            <p className="font-corps text-xs text-ardoise">jours de suite</p>
          </div>
        </div>
        <div className="flex-1 bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center gap-2">
          <Star size={22} className="text-or shrink-0" />
          <div>
            <p className="font-donnee font-semibold text-encre leading-none">{gami?.xp_total ?? '—'}</p>
            <p className="font-corps text-xs text-ardoise">XP · niveau {gami?.niveau ?? '—'}</p>
          </div>
        </div>
      </div>

      {!abonnement?.actif && abonnement !== null && (
        <div className="bg-or-100 border border-or-400 rounded-xl px-4 py-3">
          <p className="font-corps text-sm text-encre-600">
            Tu n'as pas d'abonnement actif.{' '}
            <Link to="/abonnement" className="font-semibold text-or-600 underline">S'abonner</Link>
          </p>
        </div>
      )}

      {objectif?.jours_restants !== undefined && objectif.jours_restants >= 0 && (
        <Link to="/profil" className="block bg-white border border-encre-100 rounded-xl px-4 py-3">
          <p className="font-corps text-xs text-ardoise flex items-center gap-1.5">
            <GraduationCap size={14} className="text-or" />
            Objectif {objectif.niveau_nom}
          </p>
          <p className="font-donnee font-semibold text-encre">{objectif.jours_restants} jours restants</p>
        </Link>
      )}

      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-semibold text-lg text-encre">Choisis ton entraînement</h2>
          <Link to="/progression" className="font-corps text-xs text-or font-semibold">Voir ma progression →</Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {matieres === null && <p className="col-span-2 font-corps text-sm text-ardoise">Chargement...</p>}
          {matieres?.map((m) => {
            const style = styleMatiere(m.nom);
            return (
              <Link
                key={m.id} to="/revisions"
                className="bg-white border border-encre-100 rounded-2xl p-4 hover:border-or hover:-translate-y-0.5 transition"
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl mb-3"
                  style={{ backgroundColor: `${style.couleur}1A` }}
                >
                  {style.icone}
                </div>
                <p className="font-corps font-semibold text-encre text-sm">{m.nom}</p>
                <Etoiles taux={m.taux_reussite} taille="text-xs" />
              </Link>
            );
          })}
        </div>
      </div>

      <Link
        to="/examens"
        className="block bg-white border border-encre-100 rounded-xl px-5 py-4 hover:border-or transition"
      >
        <p className="font-display font-semibold text-encre flex items-center gap-2">
          <FileText size={18} className="text-or" />
          Passer un examen blanc
        </p>
        <p className="font-corps text-sm text-ardoise mt-0.5">Teste-toi en conditions réelles →</p>
      </Link>

      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-semibold text-lg text-encre">Mes examens blancs</h2>
          {meilleurExamen.ratio >= 0 && (
            <p className="font-corps text-xs text-ardoise">
              Meilleure note :{' '}
              <span className="font-donnee font-semibold text-encre">
                {Number(meilleurExamen.note)}/{Number(meilleurExamen.bareme)}
              </span>
            </p>
          )}
        </div>

        {examens === null && <p className="font-corps text-sm text-ardoise">Chargement...</p>}
        {examens?.length === 0 && (
          <p className="bg-white border border-encre-100 rounded-xl px-4 py-3 font-corps text-sm text-ardoise">
            Aucun examen passé pour l'instant.
          </p>
        )}

        <div className="space-y-2">
          {(examens || []).slice(0, 3).map((e) => (
            <Link
              key={e.id}
              to={`/examens/${e.id}`}
              className="flex items-center justify-between bg-white border border-encre-100 rounded-xl px-4 py-3 hover:border-or transition"
            >
              <div>
                <p className="font-corps font-semibold text-encre text-sm">
                  {[e.matiere_nom, e.niveau_nom].filter(Boolean).join(' · ') || 'Examen blanc'}
                </p>
                <p className="font-corps text-xs text-ardoise mt-0.5">
                  {formatDate(e.date_debut)} · {e.nb_bonnes_reponses}/{e.nb_bonnes_reponses + e.nb_mauvaises_reponses + e.nb_non_reponses} bonnes réponses
                </p>
              </div>
              <div className="text-right">
                {e.statut === 'termine' ? (
                  <p className="font-donnee font-semibold text-encre">
                    {Number(e.note)}/{Number(e.bareme)}
                  </p>
                ) : (
                  <p className="font-corps text-xs text-or font-semibold">En cours</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
