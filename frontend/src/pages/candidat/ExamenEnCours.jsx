import { useCallback, useEffect, useState, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../../api/client';
import Sceau from '../../components/Sceau';
import RevelationBadge from '../../components/RevelationBadge';

function formaterDuree(secondes) {
  const m = Math.floor(secondes / 60).toString().padStart(2, '0');
  const s = Math.floor(secondes % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function ExamenEnCours() {
  const { id } = useParams();
  const [donnees, setDonnees] = useState(null);
  const [index, setIndex] = useState(0);
  const [reponses, setReponses] = useState({});
  const [sauvegardeReponse, setSauvegardeReponse] = useState(false);
  const [signalees, setSignalees] = useState(new Set());
  const [vueResume, setVueResume] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const [ecoule, setEcoule] = useState(0);
  const [nouveauxBadges, setNouveauxBadges] = useState([]);
  const soumissionEnCoursRef = useRef(false);

  const confirmerSoumission = useCallback(async () => {
    if (soumissionEnCoursRef.current) return;
    soumissionEnCoursRef.current = true;
    setEnvoi(true);
    setErreur('');
    try {
      const resultatFinal = await api.post(`/examens/${id}/terminer`);
      if (resultatFinal.nouveaux_badges?.length > 0) setNouveauxBadges(resultatFinal.nouveaux_badges);
      const maj = await api.get(`/examens/${id}`);
      setDonnees(maj);
    } catch (err) {
      setErreur(err.message || 'Impossible de soumettre cet examen');
      soumissionEnCoursRef.current = false;
    } finally {
      setEnvoi(false);
    }
  }, [id]);

  useEffect(() => {
    soumissionEnCoursRef.current = false;
    let actif = true;
    api.get(`/examens/${id}`)
      .then((d) => {
        if (!actif) return;
        const reponsesEnregistrees = {};
        d.questions.forEach((question, index) => {
          if (!question.reponse_utilisateur) return;
          const lettres = question.reponse_utilisateur.split(',').map((lettre) => lettre.trim()).filter(Boolean);
          reponsesEnregistrees[index] = question.type_reponse === 'multiple' ? lettres : lettres[0] || '';
        });
        setReponses(reponsesEnregistrees);
        setDonnees(d);
      })
      .catch((err) => { if (actif) setErreur(err.message || 'Impossible de charger cet examen'); });
    return () => { actif = false; };
  }, [id]);

  useEffect(() => {
    if (!donnees || donnees.examen.statut !== 'en_cours') return undefined;
    const debut = new Date(donnees.examen.date_debut).getTime();
    if (!Number.isFinite(debut)) return undefined;

    const dureeMaximale = Number(donnees.examen.duree_secondes) || 0;
    const actualiserChronometre = () => {
      const secondesEcoulees = Math.max(0, Math.floor((Date.now() - debut) / 1000));
      setEcoule(secondesEcoulees);
      if (dureeMaximale > 0 && secondesEcoulees >= dureeMaximale && !soumissionEnCoursRef.current) {
        void confirmerSoumission();
      }
    };

    actualiserChronometre();
    const intervalle = setInterval(actualiserChronometre, 1000);
    return () => clearInterval(intervalle);
  }, [donnees, confirmerSoumission]);

  if (!donnees) {
    return <p className="p-6 font-corps text-ardoise">{erreur || 'Chargement...'}</p>;
  }

  const { examen, questions } = donnees;
  const termine = examen.statut === 'termine';

  if (termine) {
    const pourcentage = Math.round((Number(examen.note) / Number(examen.bareme)) * 100);
    const etoiles = Math.round((pourcentage / 100) * 5);
    return (
      <div className="px-5 py-6 space-y-6">
        <div className="bg-encre rounded-2xl px-6 py-8 flex flex-col items-center">
          <p className="font-corps text-or text-sm font-semibold mb-3">🏆 Résultat</p>
          <Sceau
            valeur={Number(examen.note)} max={Number(examen.bareme)} taille={140} epaisseur={12}
            libelle={`${examen.note}`} sousLibelle={`/ ${examen.bareme}`}
          />
          <p className="text-2xl mt-3">{'⭐'.repeat(etoiles)}{'☆'.repeat(5 - etoiles)}</p>
          <div className="flex gap-4 mt-4 font-corps text-sm">
            <span className="text-succes">{examen.nb_bonnes_reponses} bonnes</span>
            <span className="text-erreur">{examen.nb_mauvaises_reponses} fausses</span>
            <span className="text-encre-100">{examen.nb_non_reponses} sans réponse</span>
          </div>
          <p className="font-corps text-xs text-encre-100 mt-2">Temps : {formaterDuree(examen.duree_secondes)}</p>
        </div>

        <div className="space-y-3">
          {questions.map((q, i) => {
            const bonnesReponses = new Set(String(q.reponse_correcte || '').split(',').map((valeur) => valeur.trim().toUpperCase()));
            const reponsesDonnees = new Set(String(q.reponse_utilisateur || '').split(',').map((valeur) => valeur.trim().toUpperCase()));
            return (
              <div key={q.id || i} className="bg-white border border-encre-100 rounded-xl p-4">
                <p className="font-corps text-xs font-semibold text-ardoise mb-1">
                  {q.est_correcte ? 'Bonne réponse' : q.reponse_utilisateur ? 'Pas tout à fait' : 'Sans réponse'}
                </p>
                <p className="font-corps font-medium text-encre mb-2">{i + 1}. {q.enonce}</p>
                {q.choix && Object.entries(q.choix).map(([lettre, texte]) => {
                  const estBonneReponse = bonnesReponses.has(lettre.toUpperCase());
                  const estReponseDonnee = reponsesDonnees.has(lettre.toUpperCase());
                  let style = 'text-ardoise';
                  if (estBonneReponse) style = 'text-succes font-semibold';
                  else if (estReponseDonnee) style = 'text-erreur font-semibold';
                  return (
                    <p key={lettre} className={`font-corps text-sm ${style}`}>
                      {lettre}. {texte}
                      {estReponseDonnee && '  (ta réponse)'}
                      {estBonneReponse && '  ✓'}
                    </p>
                  );
                })}
                {q.explication && <p className="font-corps text-xs text-ardoise mt-2 italic">{q.explication}</p>}
              </div>
            );
          })}
        </div>

        <Link to="/examens" className="block text-center font-corps font-semibold text-or">← Retour aux examens</Link>
        <RevelationBadge badges={nouveauxBadges} onTermine={() => setNouveauxBadges([])} />
      </div>
    );
  }

  async function repondre(lettre) {
    if (sauvegardeReponse) return;
    setErreur('');
    const precedente = reponses[index];
    const choixActuels = Array.isArray(precedente) ? precedente : precedente ? [precedente] : [];
    const prochaine = questions[index].type_reponse === 'multiple'
      ? choixActuels.includes(lettre)
        ? choixActuels.filter((choix) => choix !== lettre)
        : [...choixActuels, lettre].sort()
      : lettre;
    const valeurApi = Array.isArray(prochaine) ? prochaine.join(',') : prochaine;
    setReponses((actuel) => ({ ...actuel, [index]: prochaine }));
    setSauvegardeReponse(true);
    try {
      await api.post(`/examens/${id}/reponses`, {
        question_id: questions[index].id,
        reponse_donnee: valeurApi || null,
      });
    } catch (err) {
      setReponses((actuel) => {
        if (actuel[index] !== prochaine) return actuel;
        const restauree = { ...actuel };
        if (precedente === undefined) delete restauree[index];
        else restauree[index] = precedente;
        return restauree;
      });
      setErreur(err.message || 'Impossible d’enregistrer ta réponse');
    } finally {
      setSauvegardeReponse(false);
    }
  }

  function basculerSignalement() {
    setSignalees((s) => {
      const copie = new Set(s);
      if (copie.has(index)) copie.delete(index);
      else copie.add(index);
      return copie;
    });
  }

  // Écran résumé avant soumission finale
  if (vueResume) {
    const nbRepondues = questions.filter((_, questionIndex) => {
      const reponse = reponses[questionIndex];
      return Array.isArray(reponse) ? reponse.length > 0 : Boolean(reponse);
    }).length;
    const nbNonRepondues = questions.length - nbRepondues;
    return (
      <div className="px-5 py-6">
        <div className="bg-encre-900 text-papier rounded-xl px-4 py-2 inline-flex items-center gap-2 mb-5">
          <span className="text-or">🔥</span>
          <span className="font-corps text-sm font-semibold">MODE EXAMEN</span>
        </div>

        <h1 className="font-display font-semibold text-xl text-encre mb-1">Avant de soumettre</h1>
        {erreur && <p className="text-sm font-corps text-erreur mb-3">{erreur}</p>}
        <p className="font-corps text-sm text-ardoise mb-5">
          {nbRepondues} / {questions.length} question{questions.length > 1 ? 's' : ''} répondue{nbRepondues > 1 ? 's' : ''}
        </p>
        {nbNonRepondues > 0 && (
          <div role="alert" className="mb-5 rounded-xl border border-or/40 bg-or-100 px-4 py-3">
            <p className="font-corps text-sm font-semibold text-encre">
              Attention : {nbNonRepondues} question{nbNonRepondues > 1 ? 's sont' : ' est'} sans réponse.
            </p>
            <p className="font-corps text-sm text-encre-600 mt-1">
              Tu peux revenir dessus ou soumettre quand même; une question sans réponse ne rapporte aucun point.
            </p>
          </div>
        )}

        <div className="grid grid-cols-5 gap-2 mb-6">
          {questions.map((q, i) => {
            const reponse = reponses[i];
            const repondue = Array.isArray(reponse) ? reponse.length > 0 : Boolean(reponse);
            const signalee = signalees.has(i);
            return (
              <button
                key={i} onClick={() => { setIndex(i); setVueResume(false); }}
                className={`aspect-square rounded-lg font-donnee text-sm font-semibold flex items-center justify-center relative ${
                  repondue ? 'bg-succes/15 text-succes' : 'bg-encre-100 text-ardoise'
                }`}
              >
                {i + 1}
                {signalee && <span className="absolute -top-1 -right-1 text-xs">🚩</span>}
              </button>
            );
          })}
        </div>

        <div className="flex gap-3">
          <button
            onClick={() => setVueResume(false)}
            className="flex-1 font-corps font-semibold text-encre border border-encre-100 rounded-lg py-2.5"
          >
            ← Revenir à l'examen
          </button>
          <button
            onClick={confirmerSoumission} disabled={envoi || sauvegardeReponse}
            className="flex-1 font-corps font-semibold text-encre bg-or rounded-lg py-2.5 disabled:opacity-60"
          >
            {envoi ? 'Envoi...' : nbNonRepondues > 0 ? 'Soumettre malgré les questions sans réponse' : 'Confirmer et soumettre'}
          </button>
        </div>
      </div>
    );
  }

  const q = questions[index];
  const estSignalee = signalees.has(index);
  const dureeMaximale = Number(examen.duree_secondes) || 0;
  const tempsAffiche = dureeMaximale > 0 ? Math.max(0, dureeMaximale - ecoule) : ecoule;

  return (
    <div className="px-5 py-6">
      {erreur && <p className="mb-4 rounded-lg bg-erreur/10 px-3 py-2 font-corps text-sm text-erreur">{erreur}</p>}
      <div className="flex items-center justify-between mb-4">
        <div className="bg-encre-900 text-papier rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
          <span className="text-or text-sm">🔥</span>
          <span className="font-donnee text-sm font-semibold">
            {dureeMaximale > 0 ? 'Temps restant' : 'Chrono'} {formaterDuree(tempsAffiche)}
          </span>
        </div>
        <p className="font-corps text-xs text-ardoise">Question {index + 1} / {questions.length}</p>
      </div>

      <div className="h-1.5 bg-encre-100 rounded-full overflow-hidden mb-4">
        <div className="h-full bg-or transition-all" style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
      </div>

      <div className="bg-white border border-encre-100 rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3 mb-4">
          <p className="font-display font-medium text-lg text-encre">{q.enonce}</p>
          <button
            onClick={basculerSignalement}
            className={`shrink-0 text-lg ${estSignalee ? 'opacity-100' : 'opacity-30'}`}
            title="Signaler cette question pour la revoir"
          >
            🚩
          </button>
        </div>
        {q.type_reponse === 'multiple' && (
          <p className="font-corps text-xs text-ardoise mb-3">Plusieurs réponses sont possibles.</p>
        )}
        <div className="space-y-2">
          {q.choix && Object.entries(q.choix).map(([lettre, texte]) => {
            const reponse = reponses[index];
            const selectionnee = Array.isArray(reponse) ? reponse.includes(lettre) : reponse === lettre;
            return (
            <button
              key={lettre} onClick={() => repondre(lettre)}
              disabled={sauvegardeReponse || envoi}
              aria-pressed={selectionnee}
              className={`w-full text-left border rounded-xl px-4 py-3 font-corps transition ${
                selectionnee ? 'border-or bg-or-100' : 'border-encre-100 hover:border-or'
              }`}
            >
              <span className="font-donnee font-semibold mr-2">{lettre}.</span>{texte}
            </button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-3 mt-5">
        <button
          disabled={index === 0 || sauvegardeReponse} onClick={() => setIndex((i) => i - 1)}
          className="flex-1 font-corps font-semibold text-encre border border-encre-100 rounded-lg py-2.5 disabled:opacity-30"
        >
          ← Précédent
        </button>
        {index < questions.length - 1 ? (
          <button
            disabled={sauvegardeReponse}
            onClick={() => setIndex((i) => i + 1)}
            className="flex-1 font-corps font-semibold text-papier bg-encre rounded-lg py-2.5"
          >
            Suivant →
          </button>
        ) : (
          <button
            disabled={sauvegardeReponse}
            onClick={() => setVueResume(true)}
            className="flex-1 font-corps font-semibold text-encre bg-or rounded-lg py-2.5"
          >
            Voir le résumé
          </button>
        )}
      </div>
    </div>
  );
}
