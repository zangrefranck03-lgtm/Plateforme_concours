import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import RevelationBadge from '../../components/RevelationBadge';

export default function Revisions() {
  const [searchParams] = useSearchParams();
  const [questions, setQuestions] = useState(null);
  const [index, setIndex] = useState(0);
  const [reponseChoisie, setReponseChoisie] = useState('');
  const [resultat, setResultat] = useState(null); // { est_correcte, reponse_correcte, explication }
  const [enCours, setEnCours] = useState(false);
  const [nouveauxBadges, setNouveauxBadges] = useState([]);
  const [erreur, setErreur] = useState('');
  const [niveaux, setNiveaux] = useState([]);
  const [matieres, setMatieres] = useState([]);
  const [niveauId, setNiveauId] = useState(() => searchParams.get('niveau_id') || '');
  const [matiereId, setMatiereId] = useState(() => searchParams.get('matiere_id') || '');
  const [sousThemeId, setSousThemeId] = useState(() => searchParams.get('sous_theme_id') || '');

  async function chargerQuestions(niveau = niveauId, matiere = matiereId, sousTheme = sousThemeId) {
    setErreur('');
    setQuestions(null);
    setIndex(0);
    setResultat(null);
    setReponseChoisie('');
    const params = new URLSearchParams({ limite: '20' });
    if (niveau) params.set('niveau_id', niveau);
    if (matiere) params.set('matiere_id', matiere);
    if (sousTheme) params.set('sous_theme_id', sousTheme);
    try {
      setQuestions(await api.get(`/revisions/aujourdhui?${params.toString()}`));
    } catch (err) {
      setErreur(err.message || 'Impossible de charger tes révisions');
    }
  }

  useEffect(() => {
    api.get('/niveaux').then(setNiveaux);
    chargerQuestions(niveauId, matiereId, sousThemeId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.get(niveauId ? `/matieres?niveau_id=${niveauId}` : '/matieres').then(setMatieres);
  }, [niveauId]);

  async function valider() {
    if (!reponseChoisie) return;
    setEnCours(true);
    try {
      setErreur('');
      const r = await api.post('/revisions/repondre', {
        question_id: questions[index].id,
        reponse_donnee: reponseChoisie,
      });
      setResultat(r);
      if (r.nouveaux_badges?.length > 0) setNouveauxBadges(r.nouveaux_badges);
    } catch (err) {
      setErreur(err.message || 'Impossible d’enregistrer ta réponse');
    } finally {
      setEnCours(false);
    }
  }

  function suivante() {
    setResultat(null);
    setReponseChoisie('');
    setIndex((i) => i + 1);
  }

  const barreFiltres = (
    <div className="flex flex-col gap-2 mb-4 sm:flex-row">
      <select
        value={niveauId}
        onChange={(e) => {
          const nouveauNiveau = e.target.value;
          setNiveauId(nouveauNiveau);
          setMatiereId('');
          setSousThemeId('');
          chargerQuestions(nouveauNiveau, '', '');
        }}
        className="w-full min-w-0 rounded-lg border border-encre-100 px-3 py-2 font-corps text-sm bg-white focus:outline-none focus:ring-2 focus:ring-or sm:flex-1"
      >
        <option value="">Tous les niveaux de concours</option>
        {niveaux.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
      </select>
      <select
        value={matiereId}
        onChange={(e) => {
          const nouvelleMatiere = e.target.value;
          setMatiereId(nouvelleMatiere);
          setSousThemeId('');
          chargerQuestions(niveauId, nouvelleMatiere, '');
        }}
        className="w-full min-w-0 rounded-lg border border-encre-100 px-3 py-2 font-corps text-sm bg-white focus:outline-none focus:ring-2 focus:ring-or sm:flex-1"
      >
        <option value="">Toutes les matières</option>
        {matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
      </select>
    </div>
  );

  if (questions === null) {
    return (
      <div className="p-6">
        {erreur ? (
          <div className="text-center mt-12">
            <p className="font-corps text-erreur">{erreur}</p>
            <button onClick={() => chargerQuestions()} className="mt-4 bg-encre text-papier font-corps font-semibold rounded-lg px-4 py-2">
              Réessayer
            </button>
          </div>
        ) : (
          <p className="font-corps text-ardoise">Chargement de tes révisions...</p>
        )}
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="px-5 py-6">
        {barreFiltres}
        <div className="text-center mt-12">
          <p className="font-display font-semibold text-xl text-encre">
            {sousThemeId ? 'Aucune question disponible pour ce thème' : "Rien à réviser pour l'instant"}
          </p>
          <p className="font-corps text-ardoise mt-2">
            {sousThemeId
              ? 'Ce thème ne contient pas encore de question validée pour le niveau choisi.'
              : 'Reviens plus tard, ou passe un examen blanc pour découvrir de nouvelles questions.'}
          </p>
          {sousThemeId && (
            <button
              onClick={() => {
                setSousThemeId('');
                chargerQuestions(niveauId, matiereId, '');
              }}
              className="mt-4 font-corps text-sm font-semibold text-encre underline underline-offset-4"
            >
              Élargir aux autres thèmes
            </button>
          )}
        </div>
      </div>
    );
  }

  if (index >= questions.length) {
    return (
      <div className="px-5 py-6">
        {barreFiltres}
        <div className="text-center mt-12">
          <p className="font-display font-semibold text-xl text-encre">Série terminée 🎉</p>
          <p className="font-corps text-ardoise mt-2">Tu as révisé {questions.length} question{questions.length > 1 ? 's' : ''}. Reviens demain pour la suite.</p>
        </div>
      </div>
    );
  }

  const q = questions[index];

  return (
    <div className="px-5 py-6">
      {barreFiltres}

      <div className="flex items-center justify-between mb-4">
        <p className="font-corps text-xs text-ardoise">Question {index + 1} / {questions.length}</p>
        <div className="h-1.5 flex-1 mx-3 bg-encre-100 rounded-full overflow-hidden">
          <div className="h-full bg-or transition-all" style={{ width: `${(index / questions.length) * 100}%` }} />
        </div>
      </div>

      <div className="bg-white border border-encre-100 rounded-2xl p-5">
        {erreur && (
          <p className="mb-4 rounded-lg bg-erreur/10 px-3 py-2 font-corps text-sm text-erreur">{erreur}</p>
        )}
        <p className="font-display font-medium text-lg text-encre mb-4">{q.enonce}</p>

        <div className="space-y-2">
          {q.choix && Object.entries(q.choix).map(([lettre, texte]) => {
            const estSelectionnee = reponseChoisie === lettre;
            const estCorrecte = resultat && lettre === resultat.reponse_correcte;
            const estMauvaiseSelection = resultat && estSelectionnee && !resultat.est_correcte;

            let style = 'border-encre-100 hover:border-or';
            if (resultat) {
              if (estCorrecte) style = 'border-succes bg-succes/10';
              else if (estMauvaiseSelection) style = 'border-erreur bg-erreur/10';
              else style = 'border-encre-100 opacity-60';
            } else if (estSelectionnee) {
              style = 'border-or bg-or-100';
            }

            return (
              <button
                key={lettre} disabled={!!resultat}
                onClick={() => setReponseChoisie(lettre)}
                className={`w-full text-left border rounded-xl px-4 py-3 font-corps transition ${style}`}
              >
                <span className="font-donnee font-semibold mr-2">{lettre}.</span>{texte}
              </button>
            );
          })}
        </div>

        {resultat && (
          <div className={`mt-4 rounded-xl px-4 py-3 ${resultat.est_correcte ? 'bg-succes/10' : 'bg-erreur/10'}`}>
            <div className="flex items-center justify-between">
              <p className={`font-corps font-semibold ${resultat.est_correcte ? 'text-succes' : 'text-erreur'}`}>
                {resultat.est_correcte ? 'Bonne réponse !' : 'Pas tout à fait'}
              </p>
              {resultat.est_correcte && (
                <span className="font-donnee font-semibold text-or text-sm animate-bounce">+10 XP</span>
              )}
            </div>
            {resultat.explication && (
              <p className="font-corps text-sm text-encre-600 mt-1">{resultat.explication}</p>
            )}
          </div>
        )}

        {!resultat ? (
          <button
            onClick={valider} disabled={!reponseChoisie || enCours}
            className="w-full mt-5 bg-encre text-papier font-corps font-semibold rounded-lg py-2.5 disabled:opacity-40"
          >
            Valider
          </button>
        ) : (
          <button
            onClick={suivante}
            className="w-full mt-5 bg-or text-encre font-corps font-semibold rounded-lg py-2.5"
          >
            Question suivante →
          </button>
        )}
      </div>
      <RevelationBadge badges={nouveauxBadges} onTermine={() => setNouveauxBadges([])} />
    </div>
  );
}
