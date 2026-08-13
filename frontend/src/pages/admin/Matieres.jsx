import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function Matieres() {
  const [niveaux, setNiveaux] = useState([]);
  const [matieres, setMatieres] = useState(null);
  const [form, setForm] = useState({ niveau_id: '', nom: '', ordre: '' });
  const [creation, setCreation] = useState(false);
  const [erreur, setErreur] = useState('');
  const [matiereOuverte, setMatiereOuverte] = useState(null);
  const [sousThemes, setSousThemes] = useState({});
  const [nouveauSousTheme, setNouveauSousTheme] = useState({});

  function rafraichirMatieres() {
    api.get('/matieres').then(setMatieres);
  }
  useEffect(() => {
    api.get('/niveaux').then(setNiveaux);
    rafraichirMatieres();
  }, []);

  async function creerMatiere(e) {
    e.preventDefault();
    setErreur('');
    setCreation(true);
    try {
      await api.post('/matieres', {
        niveau_id: Number(form.niveau_id),
        nom: form.nom,
        ordre: form.ordre ? Number(form.ordre) : undefined,
      });
      setForm({ niveau_id: '', nom: '', ordre: '' });
      rafraichirMatieres();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setCreation(false);
    }
  }

  async function ouvrirSousThemes(matiereId) {
    if (matiereOuverte === matiereId) {
      setMatiereOuverte(null);
      return;
    }
    setMatiereOuverte(matiereId);
    if (!sousThemes[matiereId]) {
      const liste = await api.get(`/matieres/${matiereId}/sous-themes`);
      setSousThemes((s) => ({ ...s, [matiereId]: liste }));
    }
  }

  async function ajouterSousTheme(matiereId) {
    const nom = nouveauSousTheme[matiereId];
    if (!nom) return;
    await api.post(`/matieres/${matiereId}/sous-themes`, { nom });
    const liste = await api.get(`/matieres/${matiereId}/sous-themes`);
    setSousThemes((s) => ({ ...s, [matiereId]: liste }));
    setNouveauSousTheme((n) => ({ ...n, [matiereId]: '' }));
  }

  const parNiveau = {};
  (matieres || []).forEach((m) => {
    if (!parNiveau[m.niveau_id]) parNiveau[m.niveau_id] = [];
    parNiveau[m.niveau_id].push(m);
  });

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">Matières</h1>
      <p className="font-corps text-sm text-ardoise mb-6 max-w-2xl">
        Les sous-thèmes sont invisibles pour les candidats — ils servent uniquement
        au classement interne et à la génération IA des questions.
      </p>

      <form onSubmit={creerMatiere} className="bg-white border border-encre-100 rounded-2xl p-5 mb-8 max-w-xl space-y-3">
        {erreur && <p className="text-sm font-corps text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreur}</p>}
        <div className="grid grid-cols-3 gap-3">
          <select value={form.niveau_id} onChange={(e) => setForm((f) => ({ ...f, niveau_id: e.target.value }))} required
            className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
            <option value="">Niveau</option>
            {niveaux.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
          </select>
          <input
            placeholder="Nom de la matière" required value={form.nom}
            onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
            className="col-span-2 border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
          />
        </div>
        <button type="submit" disabled={creation} className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60">
          {creation ? 'Création...' : '+ Ajouter la matière'}
        </button>
      </form>

      {niveaux.map((n) => (
        <div key={n.id} className="mb-8 max-w-2xl">
          <h2 className="font-display font-semibold text-lg text-encre mb-3">{n.nom}</h2>
          {(parNiveau[n.id] || []).length === 0 ? (
            <p className="font-corps text-sm text-ardoise">Aucune matière pour ce niveau pour l'instant.</p>
          ) : (
            <div className="space-y-2">
              {parNiveau[n.id].map((m) => (
                <div key={m.id} className="bg-white border border-encre-100 rounded-xl">
                  <button
                    onClick={() => ouvrirSousThemes(m.id)}
                    className="w-full flex items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="font-corps font-medium text-encre text-sm">{m.nom}</span>
                    <span className="font-corps text-xs text-ardoise">{matiereOuverte === m.id ? '▲' : '▼'} sous-thèmes</span>
                  </button>
                  {matiereOuverte === m.id && (
                    <div className="border-t border-encre-100 px-4 py-3 space-y-2">
                      {(sousThemes[m.id] || []).map((st) => (
                        <p key={st.id} className="font-corps text-sm text-ardoise">· {st.nom}</p>
                      ))}
                      {(sousThemes[m.id] || []).length === 0 && (
                        <p className="font-corps text-xs text-ardoise italic">Aucun sous-thème pour l'instant.</p>
                      )}
                      <div className="flex gap-2 pt-1">
                        <input
                          placeholder="Nouveau sous-thème" value={nouveauSousTheme[m.id] || ''}
                          onChange={(e) => setNouveauSousTheme((s) => ({ ...s, [m.id]: e.target.value }))}
                          className="flex-1 border border-encre-100 rounded-lg px-3 py-1.5 font-corps text-sm"
                        />
                        <button
                          onClick={() => ajouterSousTheme(m.id)}
                          className="bg-encre-100 text-encre font-corps text-xs font-semibold rounded-lg px-3 py-1.5"
                        >
                          Ajouter
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
