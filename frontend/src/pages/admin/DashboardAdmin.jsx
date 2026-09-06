import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';

export default function DashboardAdmin() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api.get('/admin/stats').then(setStats).catch(() => setStats(null));
  }, []);

  const cartes = stats
    ? [
        { libelle: 'Candidats inscrits', valeur: stats.nb_candidats, lien: null },
        { libelle: 'Abonnements actifs', valeur: stats.abonnements_actifs, lien: '/admin/abonnements' },
        { libelle: 'Revenus (FCFA)', valeur: Number(stats.revenus_fcfa).toLocaleString('fr-FR'), lien: '/admin/abonnements' },
        { libelle: 'Questions validées', valeur: stats.questions.validees, lien: '/admin/questions' },
        { libelle: 'Questions à valider', valeur: stats.questions.en_attente, lien: '/admin/validation' },
        { libelle: 'Examens terminés', valeur: stats.examens_termines, lien: null },
        {
          libelle: 'Taux de réussite global',
          valeur: stats.taux_reussite_global == null ? '—' : `${Number(stats.taux_reussite_global).toLocaleString('fr-FR')} %`,
          lien: null,
        },
      ]
    : [];

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-6">Tableau de bord</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-4xl">
        {stats === null ? (
          <p className="font-corps text-ardoise">Chargement...</p>
        ) : (
          cartes.map((c) => {
            const contenu = (
              <>
                <p className="font-donnee text-3xl font-semibold text-encre">{c.valeur}</p>
                <p className="font-corps text-sm text-ardoise mt-1">{c.libelle}</p>
              </>
            );
            return c.lien ? (
              <Link key={c.libelle} to={c.lien} className="bg-white border border-encre-100 rounded-2xl p-6 hover:border-or transition">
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
    </div>
  );
}
