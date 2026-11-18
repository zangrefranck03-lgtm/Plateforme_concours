import { useEffect, useState } from 'react';
import { api } from '../../api/client';

const ORIGINES = [
  { valeur: '', libelle: 'Toutes origines' },
  { valeur: 'import_ia', libelle: 'Import IA' },
  { valeur: 'generation_ia', libelle: 'Génération IA' },
  { valeur: 'manuel', libelle: 'Manuel' },
];

// Aperçu de la page du document d'origine, pour comparer la question extraite
// au texte réel avant de la valider. L'image est chargée à la demande.
function ApercuPageSource({ sourceId, page }) {
  const [ouvert, setOuvert] = useState(false);
  const [url, setUrl] = useState(null);
  const [erreur, setErreur] = useState(null);
  const numero = Number(String(page).match(/\d+/)?.[0]);

  useEffect(() => {
    if (!ouvert || url || erreur) return undefined;
    let annule = false;
    api.blob(`/sources/${sourceId}/page/${numero}`)
      .then((blob) => { if (!annule) setUrl(URL.createObjectURL(blob)); })
      .catch((e) => { if (!annule) setErreur(e.message); });
    return () => { annule = true; };
  }, [ouvert, url, erreur, sourceId, numero]);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  if (!numero) return null;
  return (
    <div className="mb-3">
      <button
        onClick={() => setOuvert((o) => !o)}
        className="font-corps text-xs text-encre-600 underline"
      >
        {ouvert ? 'Masquer la page source' : `Voir la page source (p.${numero})`}
      </button>
      {ouvert && (
        <div className="mt-2 border border-encre-100 rounded-lg overflow-auto max-h-[28rem] bg-encre-100/30">
          {erreur && <p className="font-corps text-xs text-erreur p-3">{erreur}</p>}
          {!erreur && !url && <p className="font-corps text-xs text-ardoise p-3">Chargement de la page…</p>}
          {url && <img src={url} alt={`Page ${numero} du document source`} className="w-full h-auto" />}
        </div>
      )}
    </div>
  );
}

export default function FileValidation() {
  const [matieres, setMatieres] = useState([]);
  const [sousThemes, setSousThemes] = useState([]);
  const [filtres, setFiltres] = useState({ matiere_id: '', sous_theme_id: '', origine: '' });
  const [questions, setQuestions] = useState(null);
  const [enEdition, setEnEdition] = useState(null);
  const [brouillon, setBrouillon] = useState({});
  const [action, setAction] = useState(null);

  function rafraichir(f = filtres) {
    const params = new URLSearchParams();
    if (f.matiere_id) params.set('matiere_id', f.matiere_id);
    if (f.sous_theme_id) params.set('sous_theme_id', f.sous_theme_id);
    if (f.origine) params.set('origine', f.origine);
    const qs = params.toString();
    api.get(`/validation/file${qs ? `?${qs}` : ''}`).then(setQuestions);
  }

  useEffect(() => {
    api.get('/matieres').then(setMatieres);
    rafraichir();
  }, []);

  function changerFiltre(champ, valeur) {
    const suivant = { ...filtres, [champ]: valeur };
    if (champ === 'matiere_id') {
      suivant.sous_theme_id = '';
      if (valeur) {
        api.get(`/matieres/${valeur}/sous-themes`).then(setSousThemes);
      } else {
        setSousThemes([]);
      }
    }
    setFiltres(suivant);
    rafraichir(suivant);
  }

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

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">File de validation</h1>
      <p className="font-corps text-sm text-ardoise mb-6">
        {questions === null ? 'Chargement...' : `${questions.length} question${questions.length !== 1 ? 's' : ''} à traiter`}
      </p>

      <div className="flex flex-wrap gap-3 mb-6 max-w-3xl">
        <select
          value={filtres.matiere_id} onChange={(e) => changerFiltre('matiere_id', e.target.value)}
          className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm bg-white"
        >
          <option value="">Toutes les matières</option>
          {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
        </select>
        <select
          value={filtres.sous_theme_id} onChange={(e) => changerFiltre('sous_theme_id', e.target.value)}
          disabled={!filtres.matiere_id}
          className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm bg-white disabled:opacity-50"
        >
          <option value="">Tous les sous-thèmes</option>
          {sousThemes.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
        </select>
        <select
          value={filtres.origine} onChange={(e) => changerFiltre('origine', e.target.value)}
          className="border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm bg-white"
        >
          {ORIGINES.map((o) => <option key={o.valeur} value={o.valeur}>{o.libelle}</option>)}
        </select>
      </div>

      {questions === null ? null : questions.length === 0 ? (
        <p className="font-corps text-ardoise">Rien à valider pour ces critères.</p>
      ) : (
        <div className="space-y-4 max-w-3xl">
          {questions.map((q) => (
            <div key={q.id} className="bg-white border border-encre-100 rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.niveau}</span>
                <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.matiere}</span>
                {q.sous_theme && <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.sous_theme}</span>}
                {q.source_fichier && (
                  <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5" title={q.source_fichier}>
                    📄 {q.source_fichier.length > 24 ? `${q.source_fichier.slice(0, 24)}…` : q.source_fichier}
                  </span>
                )}
                {q.page_source && (
                  <span className="font-corps text-xs bg-encre-100 text-encre-600 rounded-full px-2 py-0.5">{q.page_source}</span>
                )}
                {q.doublon_probable_de && (
                  <span className="font-corps text-xs bg-or-100 text-or-600 rounded-full px-2 py-0.5">⚠️ Doublon probable</span>
                )}
                {q.score_confiance !== null && q.score_confiance !== undefined && (
                  <span className={`font-corps text-xs rounded-full px-2 py-0.5 ${
                    q.score_confiance >= 0.85 ? 'bg-succes/10 text-succes' :
                    q.score_confiance >= 0.6 ? 'bg-or-100 text-or-600' : 'bg-erreur/10 text-erreur'
                  }`}>
                    {q.score_confiance >= 0.85 ? '🟢' : q.score_confiance >= 0.6 ? '🟡' : '🔴'} Confiance {Math.round(q.score_confiance * 100)}%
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
                  {q.doublon_probable_de && q.doublon_enonce && (
                    <p className="font-corps text-xs text-or-600 bg-or-100 rounded-lg px-3 py-2 mb-3">
                      Très proche d’une question déjà en base : « {q.doublon_enonce} »
                    </p>
                  )}
                  {q.source_id && q.source_est_pdf && q.page_source && (
                    <ApercuPageSource sourceId={q.source_id} page={q.page_source} />
                  )}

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
