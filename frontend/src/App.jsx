import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/useAuth';
import RouteProtegee from './components/RouteProtegee';
import RouteAbonnement from './components/RouteAbonnement';
import LayoutCandidat from './components/LayoutCandidat';
import LayoutAdmin from './components/LayoutAdmin';

import Connexion from './pages/auth/Connexion';
import Inscription from './pages/auth/Inscription';
import ReinitialiserMotDePasse from './pages/auth/ReinitialiserMotDePasse';

import DashboardCandidat from './pages/candidat/DashboardCandidat';
import Revisions from './pages/candidat/Revisions';
import Examens from './pages/candidat/Examens';
import ExamenEnCours from './pages/candidat/ExamenEnCours';
import Abonnement from './pages/candidat/Abonnement';
import Progression from './pages/candidat/Progression';
import Profil from './pages/candidat/Profil';

import DashboardAdmin from './pages/admin/DashboardAdmin';
import FileValidation from './pages/admin/FileValidation';
import Questions from './pages/admin/Questions';
import Matieres from './pages/admin/Matieres';
import Concours from './pages/admin/Concours';
import Sources from './pages/admin/Sources';
import Generation from './pages/admin/Generation';
import AbonnementsAdmin from './pages/admin/AbonnementsAdmin';

function RedirectionAccueil() {
  const { utilisateur, chargement } = useAuth();
  if (chargement) return null;
  if (!utilisateur) return <Navigate to="/connexion" replace />;
  return <Navigate to={utilisateur.role === 'admin' ? '/admin' : '/'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route path="/inscription" element={<Inscription />} />
      <Route path="/reinitialiser" element={<ReinitialiserMotDePasse />} />

      <Route path="/" element={<RouteProtegee roleRequis="candidat"><LayoutCandidat /></RouteProtegee>}>
        <Route index element={<DashboardCandidat />} />
        <Route path="revisions" element={<RouteAbonnement><Revisions /></RouteAbonnement>} />
        <Route path="examens" element={<RouteAbonnement><Examens /></RouteAbonnement>} />
        <Route path="examens/:id" element={<RouteAbonnement><ExamenEnCours /></RouteAbonnement>} />
        <Route path="abonnement" element={<Abonnement />} />
        <Route path="progression" element={<RouteAbonnement><Progression /></RouteAbonnement>} />
        <Route path="profil" element={<Profil />} />
      </Route>

      <Route path="/admin" element={<RouteProtegee roleRequis="admin"><LayoutAdmin /></RouteProtegee>}>
        <Route index element={<DashboardAdmin />} />
        <Route path="validation" element={<FileValidation />} />
        <Route path="questions" element={<Questions />} />
        <Route path="matieres" element={<Matieres />} />
        <Route path="concours" element={<Concours />} />
        <Route path="sources" element={<Sources />} />
        <Route path="generation" element={<Generation />} />
        <Route path="abonnements" element={<AbonnementsAdmin />} />
      </Route>

      <Route path="*" element={<RedirectionAccueil />} />
    </Routes>
  );
}
