import { useEffect, useState } from 'react';

// Affiche les badges nouvellement débloqués un par un, en plein écran,
// façon récompense — puis se ferme automatiquement. File d'attente si
// plusieurs badges sont débloqués en même temps (ex: 100 questions +
// série de 7 jours le même jour).
export default function RevelationBadge({ badges, onTermine }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!badges || badges.length === 0) return;
    const t = setTimeout(() => {
      if (index < badges.length - 1) setIndex((i) => i + 1);
      else onTermine();
    }, 2200);
    return () => clearTimeout(t);
  }, [index, badges, onTermine]);

  if (!badges || badges.length === 0) return null;
  const badge = badges[index];

  return (
    <div
      className="fixed inset-0 bg-encre/90 flex items-center justify-center z-50 px-6"
      onClick={onTermine}
    >
      <div className="text-center animate-[fadeIn_0.3s_ease]">
        <div className="text-7xl mb-4 animate-bounce">{badge.icone}</div>
        <p className="font-corps text-or text-sm font-semibold tracking-wide uppercase mb-1">Badge débloqué</p>
        <p className="font-display font-semibold text-2xl text-papier">{badge.nom}</p>
        <p className="font-corps text-encre-100 text-sm mt-3">Touche l'écran pour continuer</p>
      </div>
    </div>
  );
}
