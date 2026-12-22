import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Flame, Star } from 'lucide-react';
import { api } from '../../api/client';

function formaterDate(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function formaterNote(note) {
  const valeur = Number(note);
  return Number.isInteger(valeur)
    ? String(valeur)
    : valeur.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

function urlRevisions(niveauId, point = null) {
  const params = new URLSearchParams({ niveau_id: String(niveauId) });
  if (point) {
    params.set('matiere_id', String(point.matiere_id));
    params.set('sous_theme_id', String(point.sous_theme_id || point.id));
  }
  return `/revisions?${params.toString()}`;
}

export default function Progression() {
  const [niveaux, setNiveaux] = useState(null);
  const [niveauId, setNiveauId] = useState('');
  const [matieres, setMatieres] = useState(null);
  const [etatPoints, setEtatPoints] = useState({ cle: '', points: null, erreur: '' });
  const [examens, setExamens] = useState(null);
  const [gamification, setGamification] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [actualisation, setActualisation] = useState(0);
  const [actualisationPoints, setActualisationPoints] = useState(0);
  const [afficherToutesMatieres, setAfficherToutesMatieres] = useState(false);

  useEffect(() => {
    let ignore = false;

    async function chargerPage() {
      setChargement(true);
      setErreur('');
      try {
        const [listeNiveaux, objectif, statistiquesMatieres, historique, activite] = await Promise.all([
          api.get('/niveaux'),
          api.get('/objectif/moi'),
          api.get('/revisions/matieres'),
          api.get('/examens/moi'),
          api.get('/gamification/moi'),
        ]);
        if (ignore) return;

        const niveauObjectif = listeNiveaux.find((niveau) => String(niveau.id) === String(objectif?.niveau_id));
        const niveauInitial = niveauObjectif || listeNiveaux[0];
        setNiveaux(listeNiveaux);
        setNiveauId(niveauInitial ? String(niveauInitial.id) : '');
        setMatieres(statistiquesMatieres);
        setExamens(historique);
        setGamification(activite);
      } catch (err) {
        if (!ignore) setErreur(err.message || 'Impossible de charger ta progression.');
      } finally {
        if (!ignore) setChargement(false);
      }
    }

    chargerPage();
    return () => { ignore = true; };
  }, [actualisation]);

  useEffect(() => {
    let ignore = false;
    if (niveauId) {
      api.get(`/revisions/points-faibles?niveau_id=${encodeURIComponent(niveauId)}`)
        .then((points) => {
          if (!ignore) setEtatPoints({ cle: `${niveauId}:${actualisationPoints}`, points, erreur: '' });
        })
        .catch((err) => {
          if (!ignore) {
            setEtatPoints({
              cle: `${niveauId}:${actualisationPoints}`,
              points: null,
              erreur: err.message || 'Impossible de charger les points à renforcer.',
            });
          }
        });
    }

    return () => { ignore = true; };
  }, [niveauId, actualisationPoints]);

  const clePoints = `${niveauId}:${actualisationPoints}`;
  const pointsFaibles = niveauId && etatPoints.cle === clePoints ? etatPoints.points : (niveauId ? null : []);
  const erreurPoints = etatPoints.cle === clePoints ? etatPoints.erreur : '';
  const chargementPoints = Boolean(niveauId && etatPoints.cle !== clePoints);
  const niveau = niveaux?.find((item) => String(item.id) === niveauId);
  const matieresNiveau = useMemo(() => {
    if (!niveau || !matieres) return [];
    return matieres
      .filter((matiere) => matiere.niveau === niveau.code)
      .sort((a, b) => {
        const tauxA = a.taux_reussite === null ? Number.POSITIVE_INFINITY : Number(a.taux_reussite);
        const tauxB = b.taux_reussite === null ? Number.POSITIVE_INFINITY : Number(b.taux_reussite);
        return tauxA - tauxB || a.nom.localeCompare(b.nom, 'fr');
      });
  }, [matieres, niveau]);

  const matieresPratiquees = matieresNiveau.filter((matiere) => Number(matiere.tentatives) > 0);
  const matieresVisibles = afficherToutesMatieres ? matieresNiveau : matieresNiveau.slice(0, 3);
  const prochainPoint = pointsFaibles?.[0] || null;
  const dernierExamen = (examens || []).find(
    (examen) => examen.statut === 'termine' && String(examen.niveau_id) === niveauId
  );
  const serieJours = Number(gamification?.serie_jours_consecutifs ?? 0);

  function recharger() {
    setActualisation((valeur) => valeur + 1);
    setActualisationPoints((valeur) => valeur + 1);
  }

  return (
    <div className="px-5 py-6 md:py-10 space-y-5">
      <header>
        <h1 className="font-display font-semibold text-2xl md:text-3xl text-encre">Ta prochaine étape</h1>
        <p className="font-corps text-sm text-ardoise mt-1">
          Renforce ce qui fera la différence au concours visé.
        </p>
      </header>

      <label className="block">
        <span className="font-corps text-sm text-encre-600 font-semibold">Niveau du concours visé</span>
        <select
          id="niveau-concours"
          value={niveauId}
          onChange={(e) => setNiveauId(e.target.value)}
          disabled={!niveaux?.length}
          className="mt-1 w-full bg-white border border-encre-100 px-3 py-2 font-corps text-sm disabled:opacity-60"
        >
          {!niveaux?.length && <option value="">Aucun niveau disponible</option>}
          {niveaux?.map((item) => <option key={item.id} value={item.id}>{item.nom}</option>)}
        </select>
      </label>

      {erreur && (
        <div role="alert" className="rounded-xl border border-erreur/30 bg-erreur/10 px-4 py-3">
          <p className="font-corps text-sm text-erreur">{erreur}</p>
          <button onClick={recharger} className="mt-2 font-corps text-sm font-semibold text-encre underline underline-offset-4">
            Réessayer
          </button>
        </div>
      )}

      {chargement && !erreur && (
        <p role="status" className="font-corps text-sm text-ardoise">Chargement de ta progression...</p>
      )}

      {!chargement && !erreur && (
        <>
          {!niveau ? (
            <section className="rounded-2xl border border-encre-100 bg-white p-5">
              <h2 className="font-display font-semibold text-lg text-encre">Choisis ton concours visé</h2>
              <p className="font-corps text-sm text-ardoise mt-1">
                Définis le niveau du concours dans ton profil pour suivre tes résultats.
              </p>
              <Link to="/profil" className="mt-4 inline-flex items-center gap-2 font-corps text-sm font-semibold text-encre underline underline-offset-4">
                Définir mon objectif <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </section>
          ) : (
            <>
              {chargementPoints && (
                <section role="status" className="rounded-2xl border border-or-400 bg-or-100 p-5">
                  <p className="font-corps text-sm text-encre-600">Recherche d’un thème à renforcer...</p>
                </section>
              )}

              {erreurPoints && (
                <section role="alert" className="rounded-2xl border border-erreur/30 bg-erreur/10 p-5">
                  <p className="font-corps text-sm text-erreur">{erreurPoints}</p>
                  <button
                    onClick={() => setActualisationPoints((valeur) => valeur + 1)}
                    className="mt-2 font-corps text-sm font-semibold text-encre underline underline-offset-4"
                  >
                    Réessayer
                  </button>
                </section>
              )}

              {!chargementPoints && !erreurPoints && prochainPoint && (
                <section className="rounded-2xl border border-or-400 bg-or-100 p-4 md:p-6">
                  <p className="font-corps text-[11px] font-extrabold uppercase tracking-[0.08em] text-encre-600">
                    Point à renforcer
                  </p>
                  <h2 className="font-display font-semibold text-lg leading-tight text-encre mt-2">
                    {prochainPoint.nom}
                  </h2>
                  <p className="font-corps text-sm leading-tight text-encre-600 mt-1">
                    {prochainPoint.matiere} ·{' '}
                    <strong className="text-erreur">{Number(prochainPoint.taux_reussite)}% de réussite</strong>
                    {' '}sur {Number(prochainPoint.tentatives)} réponses
                  </p>
                  <Link
                    to={urlRevisions(niveauId, prochainPoint)}
                    className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-encre px-4 py-2.5 font-corps text-sm font-semibold text-white hover:bg-encre-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-encre"
                    aria-label={`Réviser le thème ${prochainPoint.nom}`}
                  >
                    Réviser ce thème <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </section>
              )}

              {!chargementPoints && !erreurPoints && !prochainPoint && (
                <section className="rounded-2xl border border-or-400 bg-or-100 p-5 md:p-6">
                  <p className="font-corps text-[11px] font-extrabold uppercase tracking-[0.08em] text-encre-600">
                    Point à renforcer
                  </p>
                  <h2 className="font-display font-semibold text-lg text-encre mt-2">
                    {matieresPratiquees.length === 0
                      ? 'Commence par une première série'
                      : 'Aucun point faible confirmé pour le moment'}
                  </h2>
                  <p className="font-corps text-sm text-encre-600 mt-1">
                    {matieresPratiquees.length === 0
                      ? `Aucune réponse enregistrée pour le niveau ${niveau.nom}.`
                      : 'Un thème apparaît ici après au moins trois réponses, pour que son taux soit significatif.'}
                  </p>
                  <Link
                    to={urlRevisions(niveauId)}
                    className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-encre px-4 py-2.5 font-corps text-sm font-semibold text-white hover:bg-encre-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-encre"
                  >
                    Commencer une révision <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </section>
              )}

              <section aria-labelledby="matieres-title">
                <div className="flex items-end justify-between gap-3 mb-2">
                  <h2 id="matieres-title" className="font-display font-semibold text-lg text-encre">
                    Maîtrise des matières
                  </h2>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-corps text-xs text-ardoise text-right">
                      {matieresPratiquees.length}/{matieresNiveau.length} pratiquées
                    </span>
                    {matieresNiveau.length > 3 && (
                      <button
                        type="button"
                        aria-expanded={afficherToutesMatieres}
                        onClick={() => setAfficherToutesMatieres((visible) => !visible)}
                        className="font-corps text-xs font-semibold text-encre underline underline-offset-4"
                      >
                        {afficherToutesMatieres ? 'Réduire' : 'Tout voir'}
                      </button>
                    )}
                  </div>
                </div>
                {matieresNiveau.length === 0 ? (
                  <p className="font-corps text-sm text-ardoise py-3">
                    Aucune matière n’est encore disponible pour ce niveau.
                  </p>
                ) : (
                  <ol className="border-y border-encre-100">
                    {matieresVisibles.map((matiere, index) => {
                      const taux = matiere.taux_reussite === null ? null : Number(matiere.taux_reussite);
                      const tentatives = Number(matiere.tentatives);
                      return (
                        <li key={matiere.id} className="grid grid-cols-[2rem_minmax(0,1fr)_3rem] items-center gap-2 border-b border-encre-100 py-2 last:border-b-0">
                          <span className="font-donnee text-xs text-ardoise">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                              <p className="font-corps text-sm font-semibold text-encre">{matiere.nom}</p>
                              <span className="font-corps text-[11px] text-ardoise">
                                {tentatives > 0
                                  ? `${tentatives} ${tentatives === 1 ? 'réponse' : 'réponses'}`
                                  : 'À découvrir'}
                              </span>
                            </div>
                            {taux !== null && (
                              <div
                                role="progressbar"
                                aria-label={`Réussite en ${matiere.nom}`}
                                aria-valuemin="0"
                                aria-valuemax="100"
                                aria-valuenow={taux}
                                className="mt-2 h-1.5 overflow-hidden rounded-full bg-encre-100"
                              >
                                <div className="h-full bg-succes" style={{ width: `${taux}%` }} />
                              </div>
                            )}
                          </div>
                          <span className="font-donnee text-right text-sm font-bold text-encre">
                            {taux === null ? '—' : `${taux}%`}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>

              <section aria-labelledby="activity-title">
                <h2 id="activity-title" className="font-display font-semibold text-lg text-encre mb-2">
                  Résultats et activité
                </h2>
                <div className="grid grid-cols-3 border-y-2 border-encre">
                  <div className="min-w-0 px-2 py-3 first:pl-0">
                    <p className="font-corps text-[11px] leading-tight text-ardoise">Dernier examen</p>
                    <p className="font-donnee font-bold text-lg text-encre mt-1">
                      {dernierExamen?.note == null ? '—' : `${formaterNote(dernierExamen.note)}/${formaterNote(dernierExamen.bareme)}`}
                    </p>
                    <p className="font-corps text-[10px] leading-tight text-ardoise mt-1">
                      {dernierExamen ? formaterDate(dernierExamen.date_debut) : 'Aucun examen terminé'}
                    </p>
                  </div>
                  <div className="min-w-0 border-l border-encre-100 px-2 py-3">
                    <p className="flex items-center gap-1 font-corps text-[11px] leading-tight text-ardoise">
                      <Flame size={13} aria-hidden="true" /> Série active
                    </p>
                    <p className="font-donnee font-bold text-lg text-encre mt-1">{serieJours}</p>
                    <p className="font-corps text-[10px] leading-tight text-ardoise mt-1">
                      {serieJours === 1 ? 'jour' : 'jours'}
                    </p>
                  </div>
                  <div className="min-w-0 border-l border-encre-100 px-2 py-3">
                    <p className="flex items-center gap-1 font-corps text-[11px] leading-tight text-ardoise">
                      <Star size={13} aria-hidden="true" /> XP cumulés
                    </p>
                    <p className="font-donnee font-bold text-lg text-encre mt-1">
                      {gamification?.xp_total ?? 0}
                    </p>
                    <p className="font-corps text-[10px] leading-tight text-ardoise mt-1">
                      niveau {gamification?.niveau ?? 1}
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
