import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';

const LIBELLES_STATUT = {
  en_cours: 'Traitement en cours',
  traite: 'Traitée',
  echec: 'Échec',
};

export default function Sources() {
  const [matieres, setMatieres] = useState([]);
  const [liste, setListe] = useState(null);
  const [progression, setProgression] = useState({});
  const [form, setForm] = useState({ type: 'bibliotheque_fondateur', nom_fichier: '', matiere_id: '', pages_cibles: '', cibles_extraction: '' });
  const [fichier, setFichier] = useState(null);
  const [creation, setCreation] = useState(false);
  const [traitement, setTraitement] = useState(null);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const intervalles = useRef(new Map());

  function formatDuree(secondes) {
    if (!Number.isFinite(Number(secondes)) || Number(secondes) <= 0) return 'Estimation en cours…';
    const minutes = Math.floor(Number(secondes) / 60);
    const reste = Math.round(Number(secondes) % 60);
    return minutes > 0 ? `Environ ${minutes} min ${reste} s restantes` : `Environ ${reste} s restantes`;
  }

  function rafraichir() {
    api.get('/sources').then((l) => {
      setListe(l);
      l.filter((s) => s.statut_traitement === 'en_cours').forEach((s) => suivre(s.id));
    });
  }

  useEffect(() => {
    api.get('/matieres').then(setMatieres);
    rafraichir();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Suit l'avancement d'une source en traitement sans saturer l'API.
  function suivre(id) {
    if (intervalles.current.has(id)) return;
    const intervalle = setInterval(async () => {
      try {
        const s = await api.get(`/sources/${id}/statut`);
        setProgression((p) => ({ ...p, [id]: s }));
        if (s.statut !== 'en_cours') {
          clearInterval(intervalle);
          intervalles.current.delete(id);
          if (s.statut === 'traite') {
            setMessage(`${s.nb_questions} question(s) extraite(s) — envoyée(s) en file de validation.`);
          } else {
            setErreur(s.message || 'Traitement échoué.');
          }
          rafraichir();
        }
      } catch {
        clearInterval(intervalle);
        intervalles.current.delete(id);
      }
    }, 10000);
    intervalles.current.set(id, intervalle);
  }

  useEffect(() => () => {
    for (const intervalle of intervalles.current.values()) clearInterval(intervalle);
    intervalles.current.clear();
  }, []);

  async function creer(e) {
    e.preventDefault();
    setCreation(true);
    setErreur('');
    try {
      const donnees = new FormData();
      donnees.append('type', form.type);
      if (form.matiere_id) donnees.append('matiere_id', form.matiere_id);
      if (form.pages_cibles.trim()) donnees.append('pages_cibles', form.pages_cibles.trim());
      if (form.cibles_extraction.trim()) donnees.append('cibles_extraction', form.cibles_extraction.trim());
      if (fichier) donnees.append('fichier', fichier);
      else donnees.append('nom_fichier', form.nom_fichier);
      await api.post('/sources/upload', donnees);
      setForm({ type: 'bibliotheque_fondateur', nom_fichier: '', matiere_id: '', pages_cibles: '', cibles_extraction: '' });
      setFichier(null);
      rafraichir();
    } catch (err) {
      setErreur(err.message || 'Enregistrement impossible');
    } finally {
      setCreation(false);
    }
  }

  async function traiter(id) {
    setTraitement(id);
    setMessage('');
    setErreur('');
    try {
      await api.post(`/sources/${id}/traiter`, {});
      setProgression((p) => ({ ...p, [id]: { statut: 'en_cours', etape: 'preparation', message: 'Traitement lancé' } }));
      suivre(id);
      rafraichir();
    } catch (err) {
      setErreur(err.message || 'Lancement impossible');
    } finally {
      setTraitement(null);
    }
  }

  async function associerMatiere(id, matiereId) {
    if (!matiereId) return;
    setErreur('');
    try {
      await api.patch(`/sources/${id}`, { matiere_id: Number(matiereId) });
      setMessage('Matière associée. Tu peux maintenant relancer le traitement.');
      rafraichir();
    } catch (err) {
      setErreur(err.message || 'Association impossible');
    }
  }

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">Sources</h1>
      <p className="font-corps text-sm text-ardoise mb-6 max-w-2xl">
        Dépose un document pour en extraire les questions. Le traitement démarre en arrière-plan :
        tu peux suivre son avancement ci-dessous et continuer à utiliser l'application.
      </p>

      {(message || erreur) && (
        <p className={`mb-4 rounded-xl px-4 py-3 font-corps text-sm ${erreur ? 'bg-erreur/10 text-erreur' : 'bg-succes/10 text-succes'}`}>
          {message || erreur}
        </p>
      )}

      <form onSubmit={creer} className="bg-white border border-encre-100 rounded-2xl p-5 mb-6 max-w-2xl space-y-3">
        <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.md,.json,.csv"
          onChange={(e) => setFichier(e.target.files?.[0] || null)}
          className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
        {!fichier && (
          <input placeholder="Nom du fichier si aucun fichier n'est joint" required value={form.nom_fichier}
            onChange={(e) => setForm((f) => ({ ...f, nom_fichier: e.target.value }))}
            className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
        )}
        <div className="grid grid-cols-2 gap-3">
          <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
            <option value="bibliotheque_fondateur">Bibliothèque fondateur</option>
            <option value="cours_complementaire">Cours complémentaire</option>
          </select>
          <select value={form.matiere_id} onChange={(e) => setForm((f) => ({ ...f, matiere_id: e.target.value }))}
            className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
            <option value="">Matière (requise pour traiter)</option>
            {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
          </select>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="font-corps text-xs text-ardoise">
            <span className="font-semibold text-encre">Pages a analyser</span>
            <input
              value={form.pages_cibles}
              onChange={(e) => setForm((f) => ({ ...f, pages_cibles: e.target.value }))}
              placeholder="Ex. 20-45, 80"
              className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
            />
          </label>
          <label className="font-corps text-xs text-ardoise">
            <span className="font-semibold text-encre">Questions ou sections</span>
            <input
              value={form.cibles_extraction}
              onChange={(e) => setForm((f) => ({ ...f, cibles_extraction: e.target.value }))}
              placeholder="Ex. questions 1 a 50, culture generale"
              className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
            />
          </label>
        </div>
        <p className="font-corps text-xs text-ardoise">
          Laisse vide pour analyser tout le document. Pour un scan volumineux, indique les pages qui contiennent les QCM.
        </p>
        <button type="submit" disabled={creation} className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60">
          {creation ? 'Enregistrement...' : 'Enregistrer la source'}
        </button>
      </form>

      {liste === null ? <p className="font-corps text-ardoise">Chargement...</p> : (
        <div className="space-y-2 max-w-2xl">
          {liste.length === 0 && <p className="font-corps text-ardoise">Aucune source enregistrée.</p>}
          {liste.map((s) => {
            const prog = progression[s.id];
            const enCours = s.statut_traitement === 'en_cours';
            return (
              <div key={s.id} className="bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-corps font-medium text-encre text-sm truncate">{s.nom_fichier}</p>
                  {!s.matiere_id && s.statut_traitement !== 'traite' && (
                    <select defaultValue="" onChange={(e) => associerMatiere(s.id, e.target.value)} className="mt-2 max-w-xs border border-encre-100 rounded-lg px-2 py-1.5 font-corps text-xs">
                      <option value="">Associer une matière pour traiter</option>
                      {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
                    </select>
                  )}
                  {enCours ? (
                    <div className="mt-2 min-w-[280px]">
                      <div className="flex items-center justify-between gap-3 font-corps text-xs text-or-600">
                        <span className="flex items-center gap-2">
                          <span className="inline-block w-3 h-3 border-2 border-or border-t-transparent rounded-full animate-spin" />
                          {prog?.message || 'Traitement en cours…'}
                        </span>
                        <span>{prog?.pourcentage || 0}%</span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-encre-100" role="progressbar" aria-valuenow={prog?.pourcentage || 0} aria-valuemin="0" aria-valuemax="100">
                        <div className="h-full rounded-full bg-or transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, prog?.pourcentage || 0))}%` }} />
                      </div>
                      <p className="mt-1 font-corps text-[11px] text-ardoise">
                        {prog?.page && prog?.total_pages ? `Page ${prog.page}/${prog.total_pages} · ` : ''}{formatDuree(prog?.estimation_secondes)}
                      </p>
                    </div>
                  ) : (
                    <p className="font-corps text-xs text-ardoise mt-0.5">
                      {s.nb_questions_extraites} question(s) extraite(s) · {LIBELLES_STATUT[s.statut_traitement] || s.statut_traitement}
                    </p>
                  )}
                </div>
                {s.statut_traitement !== 'traite' && s.statut_traitement !== 'en_cours' && (
                  <button
                    onClick={() => traiter(s.id)} disabled={traitement === s.id}
                    className="bg-or text-encre font-corps text-xs font-semibold rounded-lg px-3 py-1.5 disabled:opacity-60 shrink-0"
                  >
                    {traitement === s.id ? 'Lancement...' : s.statut_traitement === 'echec' ? 'Relancer' : 'Traiter'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
