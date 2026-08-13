// L'élément signature du projet : un anneau de progression qui évoque le
// cachet officiel d'un document validé — cohérent avec le vocabulaire du
// projet (concours, validation, diplôme). Utilisé pour les scores
// d'examen, les séries de révision, et la progression globale.
export default function Sceau({ valeur, max = 100, taille = 120, epaisseur = 10, libelle, sousLibelle }) {
  const rayon = (taille - epaisseur) / 2;
  const circonference = 2 * Math.PI * rayon;
  const pourcentage = Math.min(Math.max(valeur / max, 0), 1);
  const decalage = circonference * (1 - pourcentage);

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: taille, height: taille }}>
      <svg width={taille} height={taille} className="-rotate-90">
        <circle
          cx={taille / 2} cy={taille / 2} r={rayon}
          fill="none" stroke="#D4DBE8" strokeWidth={epaisseur}
        />
        <circle
          cx={taille / 2} cy={taille / 2} r={rayon}
          fill="none" stroke="#E8A33D" strokeWidth={epaisseur}
          strokeDasharray={circonference} strokeDashoffset={decalage}
          strokeLinecap="round" className="sceau-anneau"
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center">
        <span className="font-donnee font-semibold text-encre" style={{ fontSize: taille * 0.22 }}>
          {libelle}
        </span>
        {sousLibelle && (
          <span className="font-corps text-ardoise" style={{ fontSize: taille * 0.09 }}>{sousLibelle}</span>
        )}
      </div>
    </div>
  );
}
