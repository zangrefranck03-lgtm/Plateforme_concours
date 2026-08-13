// Convertit un taux de réussite (0-100) en 0-5 étoiles pleines/vides.
export default function Etoiles({ taux, taille = 'text-sm' }) {
  if (taux === null || taux === undefined) {
    return <span className={`font-corps text-ardoise ${taille}`}>Pas encore pratiqué</span>;
  }
  const pleines = Math.round((taux / 100) * 5);
  return (
    <span className={`font-corps ${taille}`}>
      {'★'.repeat(pleines)}
      <span className="text-encre-100">{'★'.repeat(5 - pleines)}</span>
    </span>
  );
}
