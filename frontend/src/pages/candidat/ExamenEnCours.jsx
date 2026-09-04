import { useEffect, useState, useRef } from 'react';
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
  const [signalees, setSignalees] = useState(new Set());
  const [vueResume, setVueResume] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [ecoule, setEcoule] = useState(0);
  const [nouveauxBadges, setNouveauxBadges] = useState([]);
  const debutRef = useRef(null);

  useEffect(() => {
    api.get(`/examens/${id}`).then((d) => {
      setDonnees(d);
      if (d.examen.statut === 'en_cours') debutRef.current = new Date(d.examen.date_debut).getTime();
    });
  }, [id]);

  useEffect(() => {
    if (!debutRef.current) return;
    const intervalle = setInterval(() => {
      setEcoule(Math.floor((Date.now() - debutRef.current) / 1000));
    }, 1000);
    return () => clearInterval(intervalle);
  }, [donnees]);

  if (!donnees) return <p className="p-6 font-corps text-ardoise">Chargement...</p>;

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
          {questions.map((q, i) => (
            <div key={i} className="bg-white border border-encre-100 rounded-xl p-4">
              <p className="font-corps font-medium text-encre mb-2">{i + 1}. {q.enonce}</p>
              {q.choix && Object.entries(q.choix).map(([lettre, texte]) => {
                let style = 'text-ardoise';
                if (lettre === q.reponse_correcte) style = 'text-succes font-semibold';
                else if (lettre === q.reponse_utilisateur) style = 'text-erreur font-semibold';
                return (
                  <p key={lettre} className={`font-corps text-sm ${style}`}>
                    {lettre}. {texte}
                    {lettre === q.reponse_utilisateur && lettre !== q.reponse_correcte && '  (ta réponse)'}
                    {lettre === q.reponse_correcte && '  ✓'}
                  </p>
                );
              })}
              {q.explication && <p className="font-corps text-xs text-ardoise mt-2 italic">{q.explication}</p>}
            </div>
          ))}
        </div>

        <Link to="/examens" className="block text-center font-corps font-semibold text-or">← Retour aux examens</Link>
        <RevelationBadge badges={nouveauxBadges} onTermine={() => setNouveauxBadges([])} />
      </div>
    );
  }

  async function repondre(lettre) {
    setReponses((r) => ({ ...r, [index]: lettre }));
    await api.post(`/examens/${id}/reponses`, { question_id: questions[index].id, reponse_donnee: lettre });
  }

  function basculerSignalement() {
    setSignalees((s) => {
      const copie = new Set(s);
      if (copie.has(index)) copie.delete(index);
      else copie.add(index);
      return copie;
    });
  }

  async function confirmerSoumission() {
    setEnvoi(true);
    try {
      const resultatFinal = await api.post(`/examens/${id}/terminer`);
      if (resultatFinal.nouveaux_badges?.length > 0) setNouveauxBadges(resultatFinal.nouveaux_badges);
      const maj = await api.get(`/examens/${id}`);
      setDonnees(maj);
    } finally {
      setEnvoi(false);
    }
  }

  // Écran résumé avant soumission finale
  if (vueResume) {
    const nbRepondues = Object.keys(reponses).length;
    return (
      <div className="px-5 py-6">
        <div className="bg-encre-900 text-papier rounded-xl px-4 py-2 inline-flex items-center gap-2 mb-5">
          <span className="text-or">🔥</span>
          <span className="font-corps text-sm font-semibold">MODE EXAMEN</span>
        </div>

        <h1 className="font-display font-semibold text-xl text-encre mb-1">Avant de soumettre</h1>
        <p className="font-corps text-sm text-ardoise mb-5">
          {nbRepondues} / {questions.length} question{questions.length > 1 ? 's' : ''} répondue{nbRepondues > 1 ? 's' : ''}
        </p>

        <div className="grid grid-cols-5 gap-2 mb-6">
          {questions.map((q, i) => {
            const repondue = reponses[i] !== undefined;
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
            onClick={confirmerSoumission} disabled={envoi}
            className="flex-1 font-corps font-semibold text-encre bg-or rounded-lg py-2.5 disabled:opacity-60"
          >
            {envoi ? 'Envoi...' : 'Confirmer et soumettre'}
          </button>
        </div>
      </div>
    );
  }

  const q = questions[index];
  const estSignalee = signalees.has(index);

  return (
    <div className="px-5 py-6">
      <div className="flex items-center justify-between mb-4">
        <div className="bg-encre-900 text-papier rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
          <span className="text-or text-sm">🔥</span>
          <span className="font-donnee text-sm font-semibold">{formaterDuree(ecoule)}</span>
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
        <div className="space-y-2">
          {q.choix && Object.entries(q.choix).map(([lettre, texte]) => (
            <button
              key={lettre} onClick={() => repondre(lettre)}
              className={`w-full text-left border rounded-xl px-4 py-3 font-corps transition ${
                reponses[index] === lettre ? 'border-or bg-or-100' : 'border-encre-100 hover:border-or'
              }`}
            >
              <span className="font-donnee font-semibold mr-2">{lettre}.</span>{texte}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-3 mt-5">
        <button
          disabled={index === 0} onClick={() => setIndex((i) => i - 1)}
          className="flex-1 font-corps font-semibold text-encre border border-encre-100 rounded-lg py-2.5 disabled:opacity-30"
        >
          ← Précédent
        </button>
        {index < questions.length - 1 ? (
          <button
            onClick={() => setIndex((i) => i + 1)}
            className="flex-1 font-corps font-semibold text-papier bg-encre rounded-lg py-2.5"
          >
            Suivant →
          </button>
        ) : (
          <button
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
