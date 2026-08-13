import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ONGLETS = [
  { chemin: '/', libelle: 'Accueil', icone: '⌂' },
  { chemin: '/revisions', libelle: 'Réviser', icone: '◐' },
  { chemin: '/examens', libelle: 'Examens', icone: '▤' },
  { chemin: '/progression', libelle: 'Progression', icone: '◈' },
  { chemin: '/profil', libelle: 'Profil', icone: '☺' },
];

export default function LayoutCandidat() {
  const { utilisateur, deconnexion } = useAuth();

  return (
    <div className="min-h-screen bg-papier md:flex">
      {/* Sidebar — écrans larges (bureau) */}
      <aside className="hidden md:flex md:flex-col w-64 bg-encre text-papier shrink-0">
        <div className="px-5 py-5 border-b border-encre-400">
          <p className="font-display font-semibold text-lg">Succès Concours</p>
          <p className="font-corps text-xs text-encre-100">{utilisateur?.nom_complet}</p>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {ONGLETS.map((o) => (
            <NavLink
              key={o.chemin} to={o.chemin} end={o.chemin === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg font-corps text-sm transition ${
                  isActive ? 'bg-or text-encre font-semibold' : 'text-encre-100 hover:bg-encre-600'
                }`
              }
            >
              <span className="w-4 text-center">{o.icone}</span>{o.libelle}
            </NavLink>
          ))}
        </nav>
        <div className="px-5 py-4 border-t border-encre-400">
          <button onClick={deconnexion} className="font-corps text-xs text-encre-100 hover:text-or transition">
            Déconnexion
          </button>
        </div>
      </aside>

      {/* Contenu */}
      <div className="flex-1 md:min-w-0">
        <main className="pb-20 md:pb-8 max-w-lg md:max-w-3xl w-full mx-auto">
          <Outlet />
        </main>

        {/* Barre en bas — écrans étroits (mobile), masquée sur bureau */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-encre border-t border-encre-400 flex justify-around py-2">
          {ONGLETS.map((o) => (
            <NavLink
              key={o.chemin} to={o.chemin} end={o.chemin === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center px-3 py-1.5 rounded-lg font-corps text-xs transition ${
                  isActive ? 'text-or' : 'text-encre-100'
                }`
              }
            >
              <span className="text-lg leading-none mb-0.5">{o.icone}</span>
              {o.libelle}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
