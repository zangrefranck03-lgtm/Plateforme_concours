import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import {
  Users, CreditCard, Banknote, CheckCircle2, Clock, FileCheck2,
  TrendingUp, Upload, Sparkles, ClipboardCheck, ArrowRight,
} from 'lucide-react';

export default function DashboardAdmin() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/admin/stats').then(setStats).catch(() => setStats(null));
  }, []);

  const cartes = stats
    ? [
        { libelle: 'Candidats inscrits', valeur: stats.nb_candidats, icone: Users, lien: null },
        { libelle: 'Abonnements actifs', valeur: stats.abonnements_actifs, icone: CreditCard, lien: '/admin/abonnements' },
        { libelle: 'Revenus (FCFA)', valeur: Number(stats.revenus_fcfa).toLocaleString('fr-FR'), icone: Banknote, lien: '/admin/abonnements' },
        { libelle: 'Questions validées', valeur: stats.questions.validees, icone: CheckCircle2, lien: '/admin/questions' },
        { libelle: 'Questions à valider', valeur: stats.questions.en_attente, icone: Clock, lien: '/admin/validation' },
        { libelle: 'Examens terminés', valeur: stats.examens_termines, icone: FileCheck2, lien: null },
        {
          libelle: 'Taux de réussite global',
          valeur: stats.taux_reussite_global == null ? '—' : `${Number(stats.taux_reussite_global).toLocaleString('fr-FR')} %`,
          icone: TrendingUp,
          lien: null,
        },
      ]
    : [];

  const actions = [
    { libelle: 'Importer des questions', description: 'CSV, JSON, Word, PDF ou texte', chemin: '/admin/sources', icone: Upload },
    { libelle: 'Générer avec l’IA', description: 'Cibler les sous-thèmes les moins couverts', chemin: '/admin/generation', icone: Sparkles },
    { libelle: 'Valider la file', description: 'Relire et publier les questions proposées', chemin: '/admin/validation', icone: ClipboardCheck },
  ];

  const dateDuJour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="font-display font-semibold text-2xl text-encre">Tableau de bord</h1>
        <p className="font-corps text-sm text-ardoise mt-1 capitalize">{dateDuJour}</p>
      </div>

      {stats && stats.questions.en_attente > 0 && (
        <Link
          to="/admin/validation"
          className="flex items-center justify-between bg-or-100 border border-or/40 rounded-2xl px-5 py-4 mb-6 hover:border-or transition"
        >
          <div className="flex items-center gap-3">
            <Clock size={20} className="text-or-600" />
            <p className="font-corps text-sm text-encre">
              <span className="font-semibold">{stats.questions.en_attente} question(s)</span> en attente de validation
            </p>
          </div>
          <ArrowRight size={18} className="text-or-600" />
        </Link>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {stats === null ? (
          <p className="font-corps text-ardoise">Chargement...</p>
        ) : (
          cartes.map((c) => {
            const Icone = c.icone;
            const contenu = (
              <>
                <Icone size={20} strokeWidth={1.75} className="text-or-600 mb-3" />
                <p className="font-donnee text-3xl font-semibold text-encre">{c.valeur}</p>
                <p className="font-corps text-sm text-ardoise mt-1">{c.libelle}</p>
              </>
            );
            return c.lien ? (
              <Link key={c.libelle} to={c.lien} className="bg-white border border-encre-100 rounded-2xl p-6 hover:border-or transition block">
                {contenu}
              </Link>
            ) : (
              <div key={c.libelle} className="bg-white border border-encre-100 rounded-2xl p-6">
                {contenu}
              </div>
            );
          })
        )}
      </div>

      <h2 className="font-display font-semibold text-lg text-encre mt-8 mb-3">Actions rapides</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-4xl">
        {actions.map((a) => {
          const Icone = a.icone;
          return (
            <Link
              key={a.chemin}
              to={a.chemin}
              className="bg-white border border-encre-100 rounded-2xl p-5 hover:border-or transition"
            >
              <div className="w-10 h-10 rounded-xl bg-or-100 flex items-center justify-center mb-3">
                <Icone size={20} strokeWidth={1.75} className="text-or-600" />
              </div>
              <p className="font-corps font-semibold text-encre text-sm">{a.libelle}</p>
              <p className="font-corps text-xs text-ardoise mt-1">{a.description}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
