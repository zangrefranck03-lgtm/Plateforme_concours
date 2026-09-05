import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export default function RouteProtegee({ children, roleRequis }) {
  const { utilisateur, chargement } = useAuth();

  if (chargement) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-papier">
        <p className="font-corps text-ardoise">Chargement...</p>
      </div>
    );
  }
  if (!utilisateur) return <Navigate to="/connexion" replace />;
  if (roleRequis && utilisateur.role !== roleRequis) {
    return <Navigate to={utilisateur.role === 'admin' ? '/admin' : '/'} replace />;
  }
  return children;
}
