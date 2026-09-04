import { useEffect, useState } from 'react';
import { api } from '../../api/client';

const STATUTS = ['en_attente', 'modifiee', 'validee', 'rejetee'];

export default function Questions() {
  const [niveaux, setNiveaux] = useState([]);
  const [matieres, setMatieres] = useState([]);
  const [types, setTypes] = useState([]);
  const [liste, setListe] = useState(null);
  const [filtreStatut, setFiltreStatut] = useState('');
  const [formulaireOuvert, setFormulaireOuvert] = useState(false);
  const [form, setForm] = useState({ niveau_id: '', matiere_id: '', type_question_id: '', enonce: '', reponse_correcte: '', choix_a: '', choix_b: '', choix_c: '', choix_d: '' });
  const [creation, setCreation] = useState(false);
  const [erreur, setErreur] = useState('');

  useEffect(() => {
    api.get('/niveaux').then(setNiveaux);
    api.get('/types-question').then(setTypes);
  }, []);

  useEffect(() => {
    const q = filtreStatut ? `?statut=${filtreStatut}` : '';
    api.get(`/questions${q}`).then((r) => setListe(r.donnees));
  }, [filtreStatut]);

  function rafraichir() {
    const q = filtreStatut ? `?statut=${filtreStatut}` : '';
    api.get(`/questions${q}`).then((r) => setListe(r.donnees));
  }

  useEffect(() => {
    if (!form.niveau_id) return;
    api.get(`/matieres?niveau_id=${form.niveau_id}`).then(setMatieres);
  }, [form.niveau_id]);

  async function creerQuestion(e) {
    e.preventDefault();
    setErreur('');
    setCreation(true);
    try {
      const choix = {};
      ['a', 'b', 'c', 'd'].forEach((l) => { if (form[`choix_${l}`]) choix[l.toUpperCase()] = form[`choix_${l}`]; });

      await api.post('/questions', {
        niveau_id: Number(form.niveau_id),
        matiere_id: Number(form.matiere_id),
        type_question_id: Number(form.type_question_id),
        enonce: form.enonce,
        reponse_correcte: form.reponse_correcte,
        choix: Object.keys(choix).length ? choix : undefined,
      });
      setForm({ niveau_id: '', matiere_id: '', type_question_id: '', enonce: '', reponse_correcte: '', choix_a: '', choix_b: '', choix_c: '', choix_d: '' });
      setFormulaireOuvert(false);
      rafraichir();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setCreation(false);
    }
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display font-semibold text-2xl text-encre">Banque de questions</h1>
          <p className="font-corps text-sm text-ardoise">{liste ? liste.length : '...'} question{liste?.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={() => setFormulaireOuvert((v) => !v)}
          className="bg-or text-encre font-corps font-semibold rounded-lg px-4 py-2 text-sm"
        >
          {formulaireOuvert ? 'Fermer' : '+ Nouvelle question'}
        </button>
      </div>

      {formulaireOuvert && (
        <form onSubmit={creerQuestion} className="bg-white border border-encre-100 rounded-2xl p-5 mb-6 max-w-2xl space-y-3">
          {erreur && <p className="text-sm font-corps text-erreur bg-erreur/10 rounded-lg px-3 py-2">{erreur}</p>}
          <div className="grid grid-cols-3 gap-3">
            <select value={form.niveau_id} onChange={(e) => setForm((f) => ({ ...f, niveau_id: e.target.value }))} required
              className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
              <option value="">Niveau</option>
              {niveaux.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
            </select>
            <select value={form.matiere_id} onChange={(e) => setForm((f) => ({ ...f, matiere_id: e.target.value }))} required
              className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
              <option value="">Matière</option>
              {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
            <select value={form.type_question_id} onChange={(e) => setForm((f) => ({ ...f, type_question_id: e.target.value }))} required
              className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm">
              <option value="">Type</option>
              {types.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}
            </select>
          </div>

          <textarea
            placeholder="Énoncé" required value={form.enonce}
            onChange={(e) => setForm((f) => ({ ...f, enonce: e.target.value }))}
            className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm" rows={2}
          />

          <div className="grid grid-cols-2 gap-3">
            {['a', 'b', 'c', 'd'].map((l) => (
              <input
                key={l} placeholder={`Choix ${l.toUpperCase()}`} value={form[`choix_${l}`]}
                onChange={(e) => setForm((f) => ({ ...f, [`choix_${l}`]: e.target.value }))}
                className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
              />
            ))}
          </div>

          <input
            placeholder="Réponse correcte (ex: A)" required value={form.reponse_correcte}
            onChange={(e) => setForm((f) => ({ ...f, reponse_correcte: e.target.value }))}
            className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
          />

          <button type="submit" disabled={creation} className="bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2 text-sm disabled:opacity-60">
            {creation ? 'Création...' : 'Créer (statut : en attente)'}
          </button>
        </form>
      )}

      <div className="flex gap-2 mb-4">
        <button onClick={() => setFiltreStatut('')} className={`font-corps text-xs px-3 py-1.5 rounded-full ${!filtreStatut ? 'bg-encre text-papier' : 'bg-encre-100 text-encre-600'}`}>Tous</button>
        {STATUTS.map((s) => (
          <button key={s} onClick={() => setFiltreStatut(s)} className={`font-corps text-xs px-3 py-1.5 rounded-full ${filtreStatut === s ? 'bg-encre text-papier' : 'bg-encre-100 text-encre-600'}`}>{s}</button>
        ))}
      </div>

      {liste === null ? (
        <p className="font-corps text-ardoise">Chargement...</p>
      ) : (
        <div className="space-y-2 max-w-3xl">
          {liste.map((q) => (
            <div key={q.id} className="bg-white border border-encre-100 rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.statut}</span>
                <span className="font-corps text-xs text-ardoise">{q.origine}</span>
              </div>
              <p className="font-corps text-sm text-encre">{q.enonce}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
