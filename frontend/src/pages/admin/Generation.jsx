import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';

export default function Generation() {
  const [concours, setConcours] = useState([]);
  const [niveaux, setNiveaux] = useState([]);
  const [sousThemes, setSousThemes] = useState([]);
  const [sources, setSources] = useState([]);

  // Volet « concours »
  const [concoursId, setConcoursId] = useState('');
  const [nombreConcours, setNombreConcours] = useState(50);
  const [enCoursConcours, setEnCoursConcours] = useState(false);

  // Volet « thèmes multiples »
  const [themeIds, setThemeIds] = useState([]);
  const [nombreThemes, setNombreThemes] = useState(15);
  const [sourceId, setSourceId] = useState('');
  const [enCoursThemes, setEnCoursThemes] = useState(false);

  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    api.get('/concours').then(setConcours).catch(() => setConcours([]));
    api.get('/niveaux').then(setNiveaux).catch(() => setNiveaux([]));
    api.get('/matieres/sous-themes').then(setSousThemes).catch(() => setSousThemes([]));
    api.get('/sources').then(setSources).catch(() => setSources([]));
  }, []);

  const niveauNom = useMemo(() => Object.fromEntries(niveaux.map((n) => [n.id, n.nom])), [niveaux]);

  const concoursParNiveau = useMemo(() => {
    const g = {};
    for (const c of concours) {
      const cle = niveauNom[c.niveau_id] || 'Sans niveau';
      (g[cle] = g[cle] || []).push(c);
    }
    return g;
  }, [concours, niveauNom]);

  const concoursChoisi = concours.find((c) => String(c.id) === String(concoursId));
  const totalSections = (concoursChoisi?.sections || []).reduce((acc, s) => acc + s.nombre_questions, 0);

  const sousThemesParNiveau = useMemo(() => {
    const g = {};
    for (const st of sousThemes) {
      const cle = st.niveau || 'Sans niveau';
      (g[cle] = g[cle] || []).push(st);
    }
    return g;
  }, [sousThemes]);

  function grouperParMatiere(liste) {
    const g = {};
    for (const st of liste) {
      (g[st.matiere] = g[st.matiere] || []).push(st);
    }
    return g;
  }

  function basculerTheme(id) {
    setThemeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function genererConcours() {
    setEnCoursConcours(true);
    setMessage('');
    setErreur('');
    try {
      const r = await api.post('/generation/concours', {
        concours_id: Number(concoursId),
        nombre_total: Number(nombreConcours) || 50,
      });
      setMessage(`Concours « ${concoursChoisi.nom} » : ${r.nb} question(s) générée(s), ${r.nb_doublons} doublon(s) ignoré(s) — en file de validation.`);
    } catch (err) {
      setErreur(err.message || 'Génération impossible');
    } finally {
      setEnCoursConcours(false);
    }
  }

  async function genererThemes() {
    setEnCoursThemes(true);
    setMessage('');
    setErreur('');
    try {
      const r = await api.post('/generation', {
        sous_theme_ids: themeIds.map(Number),
        source_id: sourceId || undefined,
        nombre: Number(nombreThemes) || 5,
      });
      setMessage(`${r.nb} question(s) générée(s) sur ${themeIds.length} thème(s), ${r.nb_doublons} doublon(s) ignoré(s) — en file de validation.`);
    } catch (err) {
      setErreur(err.message || 'Génération impossible');
    } finally {
      setEnCoursThemes(false);
    }
  }

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">Génération IA</h1>
      <p className="font-corps text-sm text-ardoise mb-6 max-w-3xl">
        Générez un concours blanc complet (mix de matières) ou ciblez plusieurs
        sous-thèmes. Chaque question passe par la file de validation avant publication.
      </p>

      {(message || erreur) && (
        <p className={`mb-4 rounded-xl px-4 py-3 font-corps text-sm ${erreur ? 'bg-erreur/10 text-erreur' : 'bg-succes/10 text-succes'}`}>
          {message || erreur}
        </p>
      )}

      {/* ---- Volet concours ---- */}
      <div className="bg-white border border-encre-100 rounded-2xl p-5 mb-6 max-w-3xl">
        <h2 className="font-display font-semibold text-lg text-encre mb-3">Générer un concours complet</h2>
        <div className="space-y-3">
          <label className="block">
            <span className="font-corps text-sm text-encre-600 font-medium">Concours</span>
            <select
              value={concoursId}
              onChange={(e) => setConcoursId(e.target.value)}
              className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm bg-white"
            >
              <option value="">Choisir un concours…</option>
              {Object.keys(concoursParNiveau).sort().map((niveau) => (
                <optgroup key={niveau} label={niveau}>
                  {concoursParNiveau[niveau].map((c) => (
                    <option key={c.id} value={c.id}>{c.nom}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {concoursChoisi && (
            <div className="rounded-xl bg-papier border border-encre-100 p-4">
              <p className="font-corps text-xs text-ardoise">{concoursChoisi.description}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(concoursChoisi.sections || []).map((s) => (
                  <span key={s.id} className="bg-encre-100 text-encre rounded-full px-3 py-1 font-corps text-xs">
                    {s.nom} · {s.nombre_questions}
                  </span>
                ))}
              </div>
              <p className="font-corps text-xs text-ardoise mt-2">
                Total composition : <span className="font-semibold text-encre">{totalSections} questions</span>
              </p>
            </div>
          )}

          <div className="flex items-end gap-3">
            <label className="block">
              <span className="font-corps text-sm text-encre-600 font-medium">Nombre total</span>
              <input
                type="number" min={1} max={100} value={nombreConcours}
                onChange={(e) => setNombreConcours(e.target.value)}
                className="mt-1 w-28 border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
              />
            </label>
            <button
              onClick={genererConcours}
              disabled={enCoursConcours || !concoursId}
              className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60"
            >
              {enCoursConcours ? 'Génération…' : 'Générer le concours'}
            </button>
          </div>
        </div>
      </div>

      {/* ---- Volet multi-thèmes ---- */}
      <div className="bg-white border border-encre-100 rounded-2xl p-5 max-w-3xl">
        <h2 className="font-display font-semibold text-lg text-encre mb-3">Générer sur plusieurs thèmes</h2>
        <div className="space-y-3">
          <div className="rounded-xl bg-papier border border-encre-100 p-3 max-h-72 overflow-y-auto">
            {sousThemes.length === 0 ? (
              <p className="font-corps text-sm text-ardoise">Chargement des thèmes…</p>
            ) : (
              Object.keys(sousThemesParNiveau).sort().map((niveau) => (
                <div key={niveau} className="mb-3">
                  <p className="font-corps text-xs font-semibold text-encre-600 uppercase tracking-wide mb-1">{niveau}</p>
                  {Object.entries(grouperParMatiere(sousThemesParNiveau[niveau])).map(([matiere, liste]) => (
                    <div key={matiere} className="mb-2">
                      <p className="font-corps text-xs text-ardoise mb-1">{matiere}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {liste.map((st) => {
                          const actif = themeIds.includes(st.id);
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => basculerTheme(st.id)}
                              className={`rounded-full px-3 py-1 font-corps text-xs border transition ${
                                actif
                                  ? 'bg-or border-or text-encre font-semibold'
                                  : 'bg-white border-encre-100 text-ardoise hover:border-encre-300'
                              }`}
                            >
                              {st.nom}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="font-corps text-sm text-encre-600 font-medium">Nombre total</span>
              <input
                type="number" min={1} max={50} value={nombreThemes}
                onChange={(e) => setNombreThemes(e.target.value)}
                className="mt-1 w-28 border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
              />
            </label>
            <label className="block flex-1 min-w-48">
              <span className="font-corps text-sm text-encre-600 font-medium">Source d'ancrage (optionnel)</span>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm bg-white"
              >
                <option value="">Aucune (programme des thèmes)</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>{s.nom_fichier}</option>
                ))}
              </select>
            </label>
            <button
              onClick={genererThemes}
              disabled={enCoursThemes || themeIds.length === 0}
              className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60"
            >
              {enCoursThemes ? 'Génération…' : `Générer (${themeIds.length} thème(s))`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
