import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function Sources() {
  const [matieres, setMatieres] = useState([]);
  const [liste, setListe] = useState(null);
  const [form, setForm] = useState({ type: 'bibliotheque_fondateur', nom_fichier: '', matiere_id: '' });
  const [fichier, setFichier] = useState(null);
  const [creation, setCreation] = useState(false);

  function rafraichir() {
    api.get('/sources').then(setListe);
  }
  useEffect(() => {
    api.get('/matieres').then(setMatieres);
    rafraichir();
  }, []);

  async function creer(e) {
    e.preventDefault();
    setCreation(true);
    try {
      const donnees = new FormData();
      donnees.append('type', form.type);
      if (form.matiere_id) donnees.append('matiere_id', form.matiere_id);
      if (fichier) donnees.append('fichier', fichier);
      else donnees.append('nom_fichier', form.nom_fichier);
      await api.post('/sources/upload', donnees);
      setForm({ type: 'bibliotheque_fondateur', nom_fichier: '', matiere_id: '' });
      setFichier(null);
      rafraichir();
    } finally {
      setCreation(false);
    }
  }

  async function changerStatut(id, statut_traitement) {
    await api.patch(`/sources/${id}`, { statut_traitement });
    rafraichir();
  }

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">Sources</h1>
      <p className="font-corps text-sm text-ardoise mb-6 max-w-2xl">
        Enregistre ici les documents à traiter. Le dépôt du fichier et le traitement IA
        (OCR, classification, génération) restent à construire — ceci enregistre uniquement les métadonnées.
      </p>

      <form onSubmit={creer} className="bg-white border border-encre-100 rounded-2xl p-5 mb-6 max-w-2xl space-y-3">
        <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" onChange={(e) => setFichier(e.target.files?.[0] || null)}
          className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
        <input placeholder="Nom du fichier si aucun fichier n'est joint" required={!fichier} value={form.nom_fichier}
          onChange={(e) => setForm((f) => ({ ...f, nom_fichier: e.target.value }))}
          className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" />
        <div className="grid grid-cols-2 gap-3">
          <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
            <option value="bibliotheque_fondateur">Bibliothèque fondateur</option>
            <option value="cours_complementaire">Cours complémentaire</option>
          </select>
          <select value={form.matiere_id} onChange={(e) => setForm((f) => ({ ...f, matiere_id: e.target.value }))}
            className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
            <option value="">Matière (optionnel)</option>
            {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
          </select>
        </div>
        <button type="submit" disabled={creation} className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60">
          {creation ? 'Enregistrement...' : 'Enregistrer la source'}
        </button>
      </form>

      {liste === null ? <p className="font-corps text-ardoise">Chargement...</p> : (
        <div className="space-y-2 max-w-2xl">
          {liste.map((s) => (
            <div key={s.id} className="bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center justify-between">
              <div>
                <p className="font-corps font-medium text-encre text-sm">{s.nom_fichier}</p>
                <p className="font-corps text-xs text-ardoise">{s.nb_questions_extraites} question(s) extraite(s)</p>
              </div>
              <select
                value={s.statut_traitement} onChange={(e) => changerStatut(s.id, e.target.value)}
                className="border border-encre-100 rounded-lg px-2 py-1 font-corps text-xs"
              >
                <option value="en_cours">en_cours</option>
                <option value="traite">traite</option>
                <option value="echec">echec</option>
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
