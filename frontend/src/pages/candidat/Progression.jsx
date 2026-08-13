import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { styleMatiere } from '../../utils/matieres';
import Etoiles from '../../components/Etoiles';
import Sceau from '../../components/Sceau';

export default function Progression() {
  const [matieres, setMatieres] = useState(null);
  const [pointsFaibles, setPointsFaibles] = useState(null);

  useEffect(() => {
    api.get('/revisions/matieres').then(setMatieres);
    api.get('/revisions/points-faibles').then(setPointsFaibles);
  }, []);

  const pratiquees = matieres?.filter((m) => m.taux_reussite !== null) || [];
  const moyenneGlobale = pratiquees.length
    ? Math.round(pratiquees.reduce((s, m) => s + m.taux_reussite, 0) / pratiquees.length)
    : 0;

  return (
    <div className="px-5 py-6 space-y-6">
      <h1 className="font-display font-semibold text-2xl text-encre">Ma progression</h1>

      <div className="bg-encre rounded-2xl px-6 py-8 flex flex-col items-center">
        <Sceau valeur={moyenneGlobale} max={100} taille={130} epaisseur={11} libelle={`${moyenneGlobale}%`} sousLibelle="global" />
      </div>

      <div>
        <h2 className="font-display font-semibold text-lg text-encre mb-3">Par matière</h2>
        <div className="space-y-2">
          {matieres === null && <p className="font-corps text-sm text-ardoise">Chargement...</p>}
          {matieres?.map((m) => {
            const style = styleMatiere(m.nom);
            return (
              <div key={m.id} className="bg-white border border-encre-100 rounded-xl px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm" style={{ backgroundColor: `${style.couleur}1A` }}>
                    {style.icone}
                  </div>
                  <p className="font-corps font-medium text-encre text-sm">{m.nom}</p>
                </div>
                <Etoiles taux={m.taux_reussite} />
              </div>
            );
          })}
        </div>
      </div>

      {pointsFaibles && pointsFaibles.length > 0 && (
        <div>
          <h2 className="font-display font-semibold text-lg text-encre mb-3">Tes points faibles</h2>
          <div className="space-y-2 mb-4">
            {pointsFaibles.map((p) => (
              <div key={p.id} className="bg-erreur/10 border border-erreur/20 rounded-xl px-4 py-3">
                <p className="font-corps font-medium text-encre-600 text-sm">⚠️ {p.nom}</p>
                <p className="font-corps text-xs text-ardoise">{p.matiere} · {p.taux_reussite}% de réussite</p>
              </div>
            ))}
          </div>
          <Link
            to="/revisions"
            className="block text-center bg-or text-encre font-corps font-semibold rounded-lg py-2.5"
          >
            🎯 Travailler mes points faibles
          </Link>
        </div>
      )}
    </div>
  );
}
