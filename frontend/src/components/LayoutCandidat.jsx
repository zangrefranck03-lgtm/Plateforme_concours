import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { Home, BookOpen, FileText, TrendingUp, User, LogOut } from 'lucide-react';

const ONGLETS = [
  { chemin: '/', libelle: 'Accueil', icone: Home },
  { chemin: '/revisions', libelle: 'Réviser', icone: BookOpen },
  { chemin: '/examens', libelle: 'Examens', icone: FileText },
  { chemin: '/progression', libelle: 'Progression', icone: TrendingUp },
  { chemin: '/profil', libelle: 'Profil', icone: User },
];

export default function LayoutCandidat() {
  const { utilisateur, deconnexion } = useAuth();

  return (
    <div className="min-h-screen bg-papier md:flex">
      {/* Sidebar — écrans larges (bureau) */}
      <aside className="hidden md:flex md:flex-col w-64 bg-white border-r border-encre-100 shrink-0 sticky top-0 h-screen">
        <div className="px-6 py-6">
          <p className="font-display font-bold text-lg text-encre">Succès Concours</p>
          <p className="font-corps text-xs text-ardoise mt-0.5">{utilisateur?.nom_complet}</p>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {ONGLETS.map((o) => {
            const Icone = o.icone;
            return (
              <NavLink
                key={o.chemin} to={o.chemin} end={o.chemin === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-xl font-corps text-sm transition ${
                    isActive ? 'bg-encre text-white font-semibold' : 'text-ardoise hover:bg-encre-50 hover:text-encre'
                  }`
                }
              >
                <Icone size={17} strokeWidth={1.75} className="shrink-0" />
                {o.libelle}
              </NavLink>
            );
          })}
        </nav>
        <div className="px-6 py-4 border-t border-encre-100">
          <button
            onClick={deconnexion}
            className="font-corps text-xs text-ardoise hover:text-erreur transition inline-flex items-center gap-2"
          >
            <LogOut size={15} strokeWidth={1.75} />
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Contenu */}
      <div className="flex-1 md:min-w-0">
        <main className="pb-28 md:pb-8 max-w-lg md:max-w-3xl w-full mx-auto">
          <Outlet />
        </main>

        {/* Barre en bas — écrans étroits (mobile), masquée sur bureau */}
        <nav className="md:hidden fixed bottom-3 inset-x-3 z-20 bg-white/95 backdrop-blur border border-encre-100 rounded-2xl shadow-lg flex justify-around p-1.5 mb-[env(safe-area-inset-bottom)]">
          {ONGLETS.map((o) => {
            const Icone = o.icone;
            return (
              <NavLink
                key={o.chemin} to={o.chemin} end={o.chemin === '/'}
                className={({ isActive }) =>
                  `flex flex-col flex-1 items-center py-1.5 rounded-xl font-corps text-[11px] transition ${
                    isActive ? 'bg-encre text-white font-semibold' : 'text-ardoise'
                  }`
                }
              >
                <Icone size={19} strokeWidth={1.75} className="mb-0.5" />
                {o.libelle}
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
