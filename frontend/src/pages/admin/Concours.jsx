import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function Concours() {
  const [niveaux, setNiveaux] = useState([]);
  const [liste, setListe] = useState(null);
  const [form, setForm] = useState({ nom: '', organisme: '', niveau_id: '', description: '' });
  const [creation, setCreation] = useState(false);
  const [sessionAnnee, setSessionAnnee] = useState({});

  function rafraichir() {
    api.get('/concours').then(setListe);
  }
  useEffect(() => {
    api.get('/niveaux').then(setNiveaux);
    rafraichir();
  }, []);

  async function creer(e) {
    e.preventDefault();
    setCreation(true);
    try {
      await api.post('/concours', { ...form, niveau_id: form.niveau_id ? Number(form.niveau_id) : undefined });
      setForm({ nom: '', organisme: '', niveau_id: '', description: '' });
      rafraichir();
    } finally {
      setCreation(false);
    }
  }

  async function ajouterSession(concoursId) {
    const annee = sessionAnnee[concoursId];
    if (!annee) return;
    await api.post(`/concours/${concoursId}/sessions`, { annee: Number(annee) });
    setSessionAnnee((s) => ({ ...s, [concoursId]: '' }));
    rafraichir();
  }

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-6">Concours</h1>

      <form onSubmit={creer} className="bg-white border border-encre-100 rounded-2xl p-5 mb-6 max-w-2xl space-y-3">
        <input placeholder="Nom du concours" required value={form.nom} onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
          className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
        <div className="grid grid-cols-2 gap-3">
          <input placeholder="Organisme" value={form.organisme} onChange={(e) => setForm((f) => ({ ...f, organisme: e.target.value }))}
            className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
          <select value={form.niveau_id} onChange={(e) => setForm((f) => ({ ...f, niveau_id: e.target.value }))}
            className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
            <option value="">Niveau</option>
            {niveaux.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
          </select>
        </div>
        <textarea placeholder="Description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" rows={2} />
        <button type="submit" disabled={creation} className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60">
          {creation ? 'Création...' : 'Créer le concours'}
        </button>
      </form>

      {liste === null ? <p className="font-corps text-ardoise">Chargement...</p> : (
        <div className="space-y-3 max-w-2xl">
          {liste.map((c) => (
            <div key={c.id} className="bg-white border border-encre-100 rounded-xl p-4">
              <p className="font-display font-semibold text-encre">{c.nom}</p>
              <p className="font-corps text-sm text-ardoise">{c.organisme}</p>
              <div className="flex gap-2 mt-3">
                <input
                  type="number" placeholder="Année" value={sessionAnnee[c.id] || ''}
                  onChange={(e) => setSessionAnnee((s) => ({ ...s, [c.id]: e.target.value }))}
                  className="border border-encre-100 rounded-lg px-3 py-1.5 font-corps text-sm w-28"
                />
                <button onClick={() => ajouterSession(c.id)} className="bg-encre-100 text-encre font-corps text-sm font-semibold rounded-lg px-3 py-1.5">
                  + Session
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
