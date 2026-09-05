import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api/client';

// Garde-fou côté candidat : les pages de contenu payant (révisions,
// examens blancs, progression) redirigent vers /abonnement quand aucun
// abonnement actif n'est trouvé.
export default function RouteAbonnement({ children }) {
  const [statut, setStatut] = useState(null);

  useEffect(() => {
    let annule = false;
    api.get('/abonnements/moi')
      .then((s) => { if (!annule) setStatut(s); })
      .catch(() => { if (!annule) setStatut({ actif: false }); });
    return () => { annule = true; };
  }, []);

  if (statut === null) {
    return <p className="p-6 font-corps text-ardoise">Vérification de l'abonnement...</p>;
  }
  if (!statut.actif) {
    return <Navigate to="/abonnement" replace />;
  }
  return children;
}
