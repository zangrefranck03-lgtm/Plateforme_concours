import { useEffect, useRef, useState } from 'react';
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
  const [ouvert, setOuvert] = useState(true);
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
  const [selection, setSelection] = useState(() => new Set());
  const [erreurAction, setErreurAction] = useState(null);
  const [messageAction, setMessageAction] = useState(null);
  const [onglet, setOnglet] = useState('pretes');
  const [position, setPosition] = useState(0);
  const raccourcis = useRef({});

  const groupes = { pretes: [], corriger: [], doublons: [] };
  for (const question of questions || []) {
    const groupe = question.problemes?.length
      ? 'corriger'
      : question.doublon_probable_de
        ? 'doublons'
        : 'pretes';
    groupes[groupe].push(question);
  }
  const visibles = groupes[onglet];
  const index = Math.min(position, Math.max(visibles.length - 1, 0));
  const courante = visibles[index];

  async function rafraichir(f = filtres) {
    const params = new URLSearchParams();
    if (f.matiere_id) params.set('matiere_id', f.matiere_id);
    if (f.sous_theme_id) params.set('sous_theme_id', f.sous_theme_id);
    if (f.origine) params.set('origine', f.origine);
    const qs = params.toString();
    const resultat = await api.get(`/validation/file${qs ? `?${qs}` : ''}`);
    setQuestions(resultat);
  }

  useEffect(() => {
    api.get('/matieres').then(setMatieres);
    api.get('/validation/file').then(setQuestions);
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
    setSelection(new Set());
    setPosition(0);
    setEnEdition(null);
    rafraichir(suivant);
  }

  function aller(i) {
    setPosition(Math.max(0, Math.min(i, visibles.length - 1)));
    setEnEdition(null);
  }

  async function valider(id) {
    setAction(id);
    setErreurAction(null);
    try {
      await api.post(`/validation/${id}/valider`, {});
      setSelection((actuelle) => {
        const prochaine = new Set(actuelle);
        prochaine.delete(id);
        return prochaine;
      });
      rafraichir();
    } catch (e) {
      setErreurAction(e.message);
    } finally {
      setAction(null);
    }
  }

  async function validerSelection() {
    const ids = [...selection];
    if (!ids.length || !window.confirm(`Valider les ${ids.length} questions sélectionnées ?`)) return;
    setAction('masse');
    setErreurAction(null);
    setMessageAction(null);
    try {
      const resultat = await api.post('/validation/valider-en-masse', { ids });
      setSelection(new Set());
      setMessageAction(`${resultat.validees} question${resultat.validees !== 1 ? 's' : ''} validée${resultat.validees !== 1 ? 's' : ''}.`);
      await rafraichir();
    } catch (e) {
      setErreurAction(e.message);
    } finally {
      setAction(null);
    }
  }

  function selectionnerAdmissibles() {
    setSelection(new Set(
      (questions || [])
        .filter((q) => q.problemes?.length === 0)
        .map((q) => q.id)
    ));
    setErreurAction(null);
    setMessageAction(null);
  }

  function selectionnerConfianceMaximale() {
    setSelection(new Set(
      (questions || [])
        .filter((q) => Number(q.score_confiance) === 1 && q.problemes?.length === 0)
        .map((q) => q.id)
    ));
    setErreurAction(null);
    setMessageAction(null);
  }

  async function rejeter(id) {
    setAction(id);
    setErreurAction(null);
    try {
      await api.post(`/validation/${id}/rejeter`, {});
      setSelection((actuelle) => {
        const prochaine = new Set(actuelle);
        prochaine.delete(id);
        return prochaine;
      });
      rafraichir();
    } catch (e) {
      setErreurAction(e.message);
    } finally {
      setAction(null);
    }
  }

  function ouvrirEdition(q) {
    setEnEdition(q.id);
    setBrouillon({
      enonce: q.enonce,
      reponse_correcte: q.reponse_correcte || '',
      explication: q.explication || '',
      ...(q.choix && { choix: { ...q.choix } }),
    });
  }

  async function enregistrerModification(id) {
    setAction(id);
    setErreurAction(null);
    try {
      await api.patch(`/validation/${id}/modifier`, brouillon);
      setEnEdition(null);
      rafraichir();
    } catch (e) {
      setErreurAction(e.message);
    } finally {
      setAction(null);
    }
  }

  useEffect(() => {
    raccourcis.current = { aller, valider, rejeter, ouvrirEdition };
  });

  useEffect(() => {
    function surTouche(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || action !== null || enEdition) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && e.target.type !== 'checkbox') return;

      const touche = e.key.toLowerCase();
      if (touche === 'arrowdown' || touche === 'arrowright') raccourcis.current.aller(index + 1);
      else if (touche === 'arrowup' || touche === 'arrowleft') raccourcis.current.aller(index - 1);
      else if (!courante) return;
      else if (touche === 'v' && !courante.problemes?.length) raccourcis.current.valider(courante.id);
      else if (touche === 'r' && window.confirm('Rejeter cette question ?')) raccourcis.current.rejeter(courante.id);
      else if (touche === 'm') raccourcis.current.ouvrirEdition(courante);
      else return;

      e.preventDefault();
    }

    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [action, enEdition, index, courante, onglet, visibles.length]);

  return (
    <div className="p-8">
      <h1 className="font-display font-semibold text-2xl text-encre mb-1">File de validation</h1>
      <p className="font-corps text-sm text-ardoise mb-6">
        {questions === null ? 'Chargement...' : `${questions.length} question${questions.length !== 1 ? 's' : ''} à traiter`}
      </p>

      {erreurAction && <p role="alert" className="mb-4 rounded-lg bg-erreur/10 px-4 py-3 font-corps text-sm text-erreur">{erreurAction}</p>}
      {messageAction && <p role="status" className="mb-4 rounded-lg bg-succes/10 px-4 py-3 font-corps text-sm text-succes">{messageAction}</p>}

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

      {questions?.length > 0 && (
        <div className="mb-6 flex max-w-3xl flex-wrap items-center gap-3 rounded-xl border border-encre-100 bg-white p-4">
          <span className="font-corps text-sm text-encre">
            {selection.size} sélectionnée{selection.size !== 1 ? 's' : ''}
          </span>
          <button
            type="button"
            onClick={selectionnerAdmissibles}
            disabled={action !== null || !questions.some((q) => q.problemes?.length === 0)}
            className="rounded-lg bg-encre-100 px-3 py-2 font-corps text-sm text-encre disabled:opacity-50"
          >
            Sélectionner toutes les questions admissibles
          </button>
          <button
            type="button"
            onClick={selectionnerConfianceMaximale}
            disabled={action !== null || !questions.some((q) => Number(q.score_confiance) === 1 && q.problemes?.length === 0)}
            className="rounded-lg bg-encre-100 px-3 py-2 font-corps text-sm text-encre disabled:opacity-50"
          >
            Sélectionner confiance 100 % avec réponse
          </button>
          <button
            type="button"
            onClick={() => setSelection(new Set())}
            disabled={!selection.size || action !== null}
            className="rounded-lg px-3 py-2 font-corps text-sm text-ardoise disabled:opacity-50"
          >
            Tout désélectionner
          </button>
          <button
            type="button"
            onClick={validerSelection}
            disabled={!selection.size || action !== null}
            className="ml-auto rounded-lg bg-succes px-4 py-2 font-corps text-sm font-semibold text-white disabled:opacity-50"
          >
            {action === 'masse' ? 'Validation…' : `Valider ${selection.size} sélectionnée${selection.size !== 1 ? 's' : ''}`}
          </button>
          {questions.some((q) => q.problemes?.length > 0) && (
            <p className="basis-full font-corps text-xs text-ardoise">
              Les questions incohérentes sont exclues de la sélection et doivent être corrigées avant validation.
            </p>
          )}
        </div>
      )}

      {questions === null ? null : questions.length === 0 ? (
        <p className="font-corps text-ardoise">Rien à valider pour ces critères.</p>
      ) : (
        <div className="max-w-3xl">
          <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Triage des questions">
            {[
              ['pretes', 'Prêtes à valider'],
              ['corriger', 'À corriger'],
              ['doublons', 'Doublons probables'],
            ].map(([cle, libelle]) => (
              <button
                key={cle}
                type="button"
                role="tab"
                aria-selected={onglet === cle}
                onClick={() => { setOnglet(cle); setPosition(0); setEnEdition(null); }}
                className={`rounded-lg px-3 py-2 font-corps text-sm ${
                  onglet === cle ? 'bg-encre text-papier' : 'bg-white text-encre border border-encre-100'
                }`}
              >
                {libelle} ({groupes[cle].length})
              </button>
            ))}
          </div>

          {!courante ? (
            <p className="rounded-xl border border-encre-100 bg-white p-5 font-corps text-sm text-ardoise">
              Aucune question dans cette catégorie.
            </p>
          ) : (
            <>
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => aller(index - 1)}
                  disabled={index === 0}
                  className="rounded-lg border border-encre-100 bg-white px-3 py-2 font-corps text-sm text-encre disabled:opacity-40"
                >
                  ← Précédente
                </button>
                <span className="font-corps text-sm text-ardoise" aria-live="polite">
                  Question {index + 1} sur {visibles.length} · flèches pour naviguer, V valider, M modifier, R rejeter
                </span>
                <button
                  type="button"
                  onClick={() => aller(index + 1)}
                  disabled={index >= visibles.length - 1}
                  className="rounded-lg border border-encre-100 bg-white px-3 py-2 font-corps text-sm text-encre disabled:opacity-40"
                >
                  Suivante →
                </button>
              </div>
              {[courante].map((q) => (
            <div key={q.id} className="bg-white border border-encre-100 rounded-2xl p-5">
              <label className="mb-3 flex items-center gap-2 font-corps text-sm text-encre">
                <input
                  type="checkbox"
                  checked={selection.has(q.id)}
                  disabled={q.problemes?.length > 0 || !String(q.reponse_correcte || '').trim() || action !== null}
                  onChange={(e) => {
                    setSelection((actuelle) => {
                      const prochaine = new Set(actuelle);
                      if (e.target.checked) prochaine.add(q.id);
                      else prochaine.delete(q.id);
                      return prochaine;
                    });
                    setErreurAction(null);
                    setMessageAction(null);
                  }}
                  aria-label={`Sélectionner la question : ${q.enonce}`}
                  className="h-4 w-4 accent-green-700 disabled:opacity-40"
                />
                Sélectionner pour validation en masse
              </label>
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
                {!q.reponse_correcte && (
                  <span className="font-corps text-xs bg-erreur/10 text-erreur rounded-full px-2 py-0.5">Réponse à compléter</span>
                )}
                {q.problemes?.length > 0 && (
                  <span className="font-corps text-xs bg-erreur/10 text-erreur rounded-full px-2 py-0.5">
                    {q.problemes.length} problème{q.problemes.length !== 1 ? 's' : ''}
                  </span>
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
                  {brouillon.choix && (
                    <fieldset className="space-y-2">
                      <legend className="font-corps text-xs text-ardoise">Choix de réponse</legend>
                      {Object.entries(brouillon.choix).map(([lettre, texte]) => (
                        <label key={lettre} className="flex items-center gap-2 font-corps text-sm text-encre">
                          <span className="w-6 font-semibold">{lettre}.</span>
                          <input
                            value={texte}
                            onChange={(e) => setBrouillon((b) => ({
                              ...b,
                              choix: { ...b.choix, [lettre]: e.target.value },
                            }))}
                            className="w-full border border-encre-100 rounded-lg px-3 py-2"
                          />
                        </label>
                      ))}
                    </fieldset>
                  )}
                  <label className="block font-corps text-xs text-ardoise">
                    Réponse correcte
                    <input
                      value={brouillon.reponse_correcte}
                      onChange={(e) => setBrouillon((b) => ({ ...b, reponse_correcte: e.target.value }))}
                      placeholder={q.choix ? 'Lettre(s) attendue(s), ex. A ou A,C' : 'Réponse correcte'}
                      className="mt-1 w-full border border-encre-100 rounded-lg px-3 py-2 font-corps text-sm text-encre"
                    />
                    {q.choix && <span className="block mt-1">Pour un QCM, indique les lettres des choix (séparées par une virgule si nécessaire).</span>}
                  </label>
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
                      {Object.entries(q.choix).map(([lettre, texte]) => {
                        const bonneReponse = String(q.reponse_correcte || '').split(',').map((r) => r.trim().toUpperCase()).includes(lettre.toUpperCase());
                        return (
                        <p key={lettre} className={`font-corps text-sm ${bonneReponse ? 'text-succes font-semibold' : 'text-ardoise'}`}>
                          {lettre}. {texte} {bonneReponse && '✓'}
                        </p>
                        );
                      })}
                    </div>
                  )}
                  {q.explication && <p className="font-corps text-xs text-ardoise italic mb-3">{q.explication}</p>}
                  {q.problemes?.length > 0 && (
                    <ul className="mb-3 list-disc rounded-lg bg-erreur/10 px-8 py-2 font-corps text-sm text-erreur">
                      {q.problemes.map((probleme) => <li key={probleme}>{probleme}</li>)}
                    </ul>
                  )}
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
                      onClick={() => valider(q.id)} disabled={action === q.id || q.problemes?.length > 0}
                      title={q.problemes?.[0] || undefined}
                      className="bg-succes text-white font-corps text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-60"
                    >
                      {q.problemes?.length ? 'Correction requise' : '✅ Valider'}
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
            </>
          )}
        </div>
      )}
    </div>
  );
}
