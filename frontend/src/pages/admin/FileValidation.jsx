import { useEffect, useState } from 'react';
import { api } from '../../api/client';

export default function FileValidation() {
  const [questions, setQuestions] = useState(null);
  const [enEdition, setEnEdition] = useState(null); // id de la question en cours d'édition
  const [brouillon, setBrouillon] = useState({});
  const [action, setAction] = useState(null);

  function rafraichir() {
    api.get('/validation/file').then(setQuestions);
  }
  useEffect(rafraichir, []);

  async function valider(id) {
    setAction(id);
    try {
      await api.post(`/validation/${id}/valider`, {});
      rafraichir();
    } finally {
      setAction(null);
    }
  }

  async function rejeter(id) {
    setAction(id);
    try {
      await api.post(`/validation/${id}/rejeter`, {});
      rafraichir();
    } finally {
      setAction(null);
    }
  }

  function ouvrirEdition(q) {
    setEnEdition(q.id);
    setBrouillon({ enonce: q.enonce, explication: q.explication || '' });
  }

  async function enregistrerModification(id) {
    setAction(id);
    try {
      await api.patch(`/validation/${id}/modifier`, brouillon);
      setEnEdition(null);
      rafraichir();
    } finally {
      setAction(null);
    }
  }

  if (questions === null) return <p className="p-8 font-corps text-ardoise">Chargement...</p>;

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">File de validation</h1>
      <p className="font-corps text-sm text-ardoise mb-6">{questions.length} question{questions.length !== 1 ? 's' : ''} à traiter</p>

      {questions.length === 0 ? (
        <p className="font-corps text-ardoise">Rien à valider pour l'instant.</p>
      ) : (
        <div className="space-y-4 max-w-3xl">
          {questions.map((q) => (
            <div key={q.id} className="bg-white border border-encre-100 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-2">
                <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.niveau}</span>
                <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.matiere}</span>
                {q.sous_theme && <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.sous_theme}</span>}
                {q.score_confiance !== null && q.score_confiance !== undefined && (
                  <span className={`font-corps text-xs rounded-full px-2 py-0.5 ${
                    q.score_confiance >= 0.85 ? 'bg-succes/10 text-succes' :
                    q.score_confiance >= 0.6 ? 'bg-or-100 text-or-600' : 'bg-erreur/10 text-erreur'
                  }`}>
                    {q.score_confiance >= 0.85 ? '🟢' : q.score_confiance >= 0.6 ? '🟡' : '🔴'} Confiance IA {Math.round(q.score_confiance * 100)}%
                  </span>
                )}
                <span className="font-corps text-xs bg-or-100 text-or-600 rounded-full px-2 py-0.5 ml-auto">{q.origine}</span>
              </div>

              {enEdition === q.id ? (
                <div className="space-y-2">
                  <textarea
                    value={brouillon.enonce}
                    onChange={(e) => setBrouillon((b) => ({ ...b, enonce: e.target.value }))}
                    className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
                    rows={3}
                  />
                  <textarea
                    value={brouillon.explication}
                    onChange={(e) => setBrouillon((b) => ({ ...b, explication: e.target.value }))}
                    placeholder="Explication (optionnel)"
                    className="w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm"
                    rows={2}
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => enregistrerModification(q.id)} disabled={action === q.id}
                      className="bg-encre text-papier font-corps text-sm font-semibold rounded-lg px-4 py-2"
                    >
                      Enregistrer
                    </button>
                    <button onClick={() => setEnEdition(null)} className="font-corps text-sm text-ardoise px-4 py-2">
                      Annuler
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="font-corps text-encre mb-2">{q.enonce}</p>
                  {q.choix && (
                    <div className="mb-2">
                      {Object.entries(q.choix).map(([lettre, texte]) => (
                        <p key={lettre} className={`font-corps text-sm ${lettre === q.reponse_correcte ? 'text-succes font-semibold' : 'text-ardoise'}`}>
                          {lettre}. {texte} {lettre === q.reponse_correcte && '✓'}
                        </p>
                      ))}
                    </div>
                  )}
                  {q.explication && <p className="font-corps text-xs text-ardoise italic mb-3">{q.explication}</p>}

                  <div className="flex gap-2 mt-3">
                    <button
                      onClick={() => valider(q.id)} disabled={action === q.id}
                      className="bg-succes text-white font-corps text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-60"
                    >
                      ✅ Valider
                    </button>
                    <button
                      onClick={() => ouvrirEdition(q)}
                      className="bg-encre-100 text-encre font-corps text-sm font-semibold rounded-lg px-4 py-2"
                    >
                      ✏️ Modifier
                    </button>
                    <button
                      onClick={() => rejeter(q.id)} disabled={action === q.id}
                      className="bg-erreur/10 text-erreur font-corps text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-60"
                    >
                      ❌ Rejeter
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
