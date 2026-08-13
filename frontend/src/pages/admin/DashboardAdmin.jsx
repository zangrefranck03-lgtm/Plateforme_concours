import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';

export default function DashboardAdmin() {
  const [enAttente, setEnAttente] = useState(null);
  const [paiementsEnAttente, setPaiementsEnAttente] = useState(null);

  useEffect(() => {
    api.get('/validation/file').then((f) => setEnAttente(f.length));
    api.get('/paiements?statut=en_attente').then((p) => setPaiementsEnAttente(p.length));
  }, []);

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-6">Tableau de bord</h1>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
        <Link to="/admin/validation" className="bg-white border border-encre-100 rounded-2xl p-6 hover:border-or transition">
          <p className="font-donnee text-3xl font-semibold text-encre">{enAttente ?? '—'}</p>
          <p className="font-corps text-sm text-ardoise mt-1">Question{enAttente === 1 ? '' : 's'} en attente de validation</p>
        </Link>

        <Link to="/admin/abonnements" className="bg-white border border-encre-100 rounded-2xl p-6 hover:border-or transition">
          <p className="font-donnee text-3xl font-semibold text-encre">{paiementsEnAttente ?? '—'}</p>
          <p className="font-corps text-sm text-ardoise mt-1">Paiement{paiementsEnAttente === 1 ? '' : 's'} à confirmer</p>
        </Link>
      </div>
    </div>
  );
}
