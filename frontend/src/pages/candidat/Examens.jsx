import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';

export default function Examens() {
  const navigate = useNavigate();
  const [niveaux, setNiveaux] = useState([]);
  const [matieres, setMatieres] = useState([]);
  const [niveauId, setNiveauId] = useState('');
  const [matiereId, setMatiereId] = useState('');
  const [nbQuestions, setNbQuestions] = useState(10);
  const [historique, setHistorique] = useState([]);
  const [erreur, setErreur] = useState('');
  const [demarrage, setDemarrage] = useState(false);

  useEffect(() => {
    api.get('/niveaux').then((n) => {
      setNiveaux(n);
      if (n[0]) setNiveauId(String(n[0].id));
    });
    api.get('/examens/moi').then(setHistorique);
  }, []);

  useEffect(() => {
    if (!niveauId) return;
    api.get(`/matieres?niveau_id=${niveauId}`).then((m) => {
      setMatieres(m);
      setMatiereId('');
    });
  }, [niveauId]);

  async function demarrerExamen(e) {
    e.preventDefault();
    setErreur('');
    setDemarrage(true);
    try {
      const { examen } = await api.post('/examens', {
        niveau_id: Number(niveauId),
        matiere_id: matiereId ? Number(matiereId) : undefined,
        nb_questions: Number(nbQuestions),
      });
      navigate(`/examens/${examen.id}`);
    } catch (err) {
      setErreur(err.message);
    } finally {
      setDemarrage(false);
    }
  }

  return (
    <div className="px-5 py-6 space-y-6">
      <div>
        <h1 className="font-display font-semibold text-xl text-encre mb-4">Nouvel examen blanc</h1>
        <form onSubmit={demarrerExamen} className="bg-white border border-encre-100 rounded-2xl p-5 space-y-4">
          {erreur && <p className="text-sm font-corps text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreur}</p>}

          <label className="block">
            <span className="font-corps text-sm text-encre-600 font-medium">Niveau</span>
            <select
              value={niveauId} onChange={(e) => setNiveauId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps"
            >
              {niveaux.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
            </select>
          </label>

          <label className="block">
            <span className="font-corps text-sm text-encre-600 font-medium">Matière (optionnel)</span>
            <select
              value={matiereId} onChange={(e) => setMatiereId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps"
            >
              <option value="">Toutes les matières</option>
              {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </label>

          <label className="block">
            <span className="font-corps text-sm text-encre-600 font-medium">Nombre de questions</span>
            <input
              type="number" min={1} max={100} value={nbQuestions}
              onChange={(e) => setNbQuestions(e.target.value)}
              className="mt-1 w-full rounded-lg border border-encre-100 px-3 py-2 font-corps"
            />
          </label>

          <button
            type="submit" disabled={demarrage}
            className="w-full bg-encre text-papier font-corps font-semibold rounded-lg py-2.5 disabled:opacity-60"
          >
            {demarrage ? 'Démarrage...' : "Démarrer l'examen"}
          </button>
        </form>
      </div>

      <div>
        <h2 className="font-display font-semibold text-lg text-encre mb-3">Historique</h2>
        {historique.length === 0 ? (
          <p className="font-corps text-sm text-ardoise">Aucun examen passé pour l'instant.</p>
        ) : (
          <div className="space-y-2">
            {historique.map((ex) => (
              <button
                key={ex.id} onClick={() => navigate(`/examens/${ex.id}`)}
                className="w-full text-left bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center justify-between hover:border-or transition"
              >
                <div>
                  <p className="font-corps font-medium text-encre text-sm">
                    {ex.statut === 'termine' ? 'Terminé' : 'En cours'}
                  </p>
                  <p className="font-corps text-xs text-ardoise">
                    {new Date(ex.date_debut).toLocaleDateString('fr-FR')}
                  </p>
                </div>
                {ex.statut === 'termine' && (
                  <span className="font-donnee font-semibold text-encre">{ex.note}/{ex.bareme}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
