import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function Generation() {
  const [lacunes, setLacunes] = useState(null);
  const [sources, setSources] = useState([]);
  const [form, setForm] = useState({ sous_theme_id: '', source_id: '', nombre: 5 });
  const [generation, setGeneration] = useState(false);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    api.get('/generation/lacunes').then(setLacunes).catch(() => setLacunes([]));
    api.get('/sources').then(setSources).catch(() => setSources([]));
  }, []);

  async function generer(e) {
    e.preventDefault();
    setGeneration(true);
    setMessage('');
    setErreur('');
    try {
      const r = await api.post('/generation', {
        sous_theme_id: form.sous_theme_id,
        source_id: form.source_id || undefined,
        nombre: form.nombre,
      });
      setMessage(`${r.nb} question(s) générée(s) — envoyée(s) en file de validation.`);
    } catch (err) {
      setErreur(err.message || 'Génération impossible');
    } finally {
      setGeneration(false);
    }
  }

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">Génération ciblée</h1>
      <p className="font-corps text-sm text-ardoise mb-6 max-w-2xl">
        Combler les sous-thèmes peu couverts en générant des questions ancrées sur une source de cours.
        Chaque question passe par la file de validation avant publication.
      </p>

      {(message || erreur) && (
        <p className={`mb-4 rounded-xl px-4 py-3 font-corps text-sm ${erreur ? 'bg-erreur/10 text-erreur' : 'bg-succes/10 text-succes'}`}>
          {message || erreur}
        </p>
      )}

      <form onSubmit={generer} className="bg-white border border-encre-100 rounded-2xl p-5 mb-6 max-w-2xl space-y-3">
        <label className="block">
          <span className="font-corps text-sm text-encre-600 font-medium">Sous-thème à compléter</span>
          <select
            required value={form.sous_theme_id} onChange={(e) => setForm((f) => ({ ...f, sous_theme_id: e.target.value }))}
            className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm bg-white"
          >
            <option value="">Choisir un sous-thème…</option>
            {(lacunes || []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.niveau} · {l.matiere} · {l.nom} ({l.nb_validees} validée(s))
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="font-corps text-sm text-encre-600 font-medium">Source d'ancrage (optionnel)</span>
          <select
            value={form.source_id} onChange={(e) => setForm((f) => ({ ...f, source_id: e.target.value }))}
            className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm bg-white"
          >
            <option value="">Aucune (programme du sous-thème)</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>{s.nom_fichier}</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="font-corps text-sm text-encre-600 font-medium">Nombre de questions</span>
          <input
            type="number" min={1} max={20} value={form.nombre}
            onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
            className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
          />
        </label>

        <button type="submit" disabled={generation || !form.sous_theme_id}
          className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60">
          {generation ? 'Génération...' : 'Générer les questions'}
        </button>
      </form>

      <div className="max-w-2xl">
        <h2 className="font-display font-semibold text-encre mb-2">Sous-thèmes les moins couverts</h2>
        {lacunes === null ? (
          <p className="font-corps text-ardoise">Chargement...</p>
        ) : lacunes.length === 0 ? (
          <p className="font-corps text-ardoise">Aucun sous-thème enregistré.</p>
        ) : (
          <div className="space-y-2">
            {lacunes.map((l) => (
              <div key={l.id} className="bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="font-corps font-medium text-encre text-sm">{l.nom}</p>
                  <p className="font-corps text-xs text-ardoise">{l.niveau} · {l.matiere}</p>
                </div>
                <span className="font-donnee text-sm text-ardoise">{l.nb_validees} validée(s)</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
