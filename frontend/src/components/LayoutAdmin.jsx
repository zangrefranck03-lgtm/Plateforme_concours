import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import {
  LayoutDashboard, ClipboardCheck, Library, BookOpen, Trophy,
  FolderInput, Sparkles, CreditCard, LogOut,
} from 'lucide-react';

const LIENS = [
  { chemin: '/admin', libelle: 'Tableau de bord', icone: LayoutDashboard },
  { chemin: '/admin/validation', libelle: 'File de validation', icone: ClipboardCheck },
  { chemin: '/admin/questions', libelle: 'Banque de questions', icone: Library },
  { chemin: '/admin/matieres', libelle: 'Matières', icone: BookOpen },
  { chemin: '/admin/concours', libelle: 'Concours', icone: Trophy },
  { chemin: '/admin/sources', libelle: 'Sources', icone: FolderInput },
  { chemin: '/admin/generation', libelle: 'Génération IA', icone: Sparkles },
  { chemin: '/admin/abonnements', libelle: 'Abonnements & paiements', icone: CreditCard },
];

export default function LayoutAdmin() {
  const { utilisateur, deconnexion } = useAuth();

  return (
    <div className="min-h-screen bg-papier flex">
      <aside className="w-64 bg-encre text-papier flex flex-col shrink-0">
        <div className="px-5 py-5 border-b border-encre-400">
          <p className="font-display font-semibold text-lg">Succès Concours</p>
          <p className="font-corps text-xs text-encre-100 mt-0.5">Back-office admin</p>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1">
          {LIENS.map((l) => {
            const Icone = l.icone;
            return (
              <NavLink
                key={l.chemin} to={l.chemin} end={l.chemin === '/admin'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-lg font-corps text-sm transition ${
                    isActive ? 'bg-or text-encre font-semibold' : 'text-encre-100 hover:bg-encre-600'
                  }`
                }
              >
                <Icone size={17} strokeWidth={1.75} className="shrink-0" />
                {l.libelle}
              </NavLink>
            );
          })}
        </nav>
        <div className="px-5 py-4 border-t border-encre-400 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-corps text-sm text-papier truncate">{utilisateur?.nom_complet}</p>
            <p className="font-corps text-xs text-encre-100">Administrateur</p>
          </div>
          <button
            onClick={deconnexion}
            title="Déconnexion"
            className="text-encre-100 hover:text-or transition shrink-0"
          >
            <LogOut size={17} strokeWidth={1.75} />
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}
