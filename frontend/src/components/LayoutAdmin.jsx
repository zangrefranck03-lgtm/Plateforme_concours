import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

const LIENS = [
  { chemin: '/admin', libelle: 'Tableau de bord', icone: '▦' },
  { chemin: '/admin/validation', libelle: 'File de validation', icone: '✓' },
  { chemin: '/admin/questions', libelle: 'Banque de questions', icone: '≡' },
  { chemin: '/admin/matieres', libelle: 'Matières', icone: '📚' },
  { chemin: '/admin/concours', libelle: 'Concours', icone: '★' },
  { chemin: '/admin/sources', libelle: 'Sources', icone: '⌘' },
  { chemin: '/admin/generation', libelle: 'Génération IA', icone: '✦' },
  { chemin: '/admin/abonnements', libelle: 'Abonnements & paiements', icone: '$' },
];

export default function LayoutAdmin() {
  const { utilisateur, deconnexion } = useAuth();

  return (
    <div className="min-h-screen bg-papier flex">
      <aside className="w-64 bg-encre text-papier flex flex-col shrink-0">
        <div className="px-5 py-5 border-b border-encre-400">
          <p className="font-display font-semibold text-lg">Succès Concours</p>
          <p className="font-corps text-xs text-encre-100">Back-office admin</p>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {LIENS.map((l) => (
            <NavLink
              key={l.chemin} to={l.chemin} end={l.chemin === '/admin'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg font-corps text-sm transition ${
                  isActive ? 'bg-or text-encre font-semibold' : 'text-encre-100 hover:bg-encre-600'
                }`
              }
            >
              <span className="w-4 text-center">{l.icone}</span>{l.libelle}
            </NavLink>
          ))}
        </nav>
        <div className="px-5 py-4 border-t border-encre-400">
          <p className="font-corps text-sm text-papier">{utilisateur?.nom_complet}</p>
          <button onClick={deconnexion} className="font-corps text-xs text-encre-100 hover:text-or transition mt-1">
            Déconnexion
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
