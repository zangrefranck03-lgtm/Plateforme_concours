function normaliserLigne(ligne) {
  return String(ligne || '').replace(/\s+/g, ' ').trim();
}

function analyserPagesCibles(valeur) {
  const pages = new Set();
  for (const morceau of String(valeur || '').split(/[;,]/)) {
    const fragment = morceau.trim();
    if (!fragment) continue;
    const intervalle = /^(\d{1,4})\s*[-aà]\s*(\d{1,4})$/i.exec(fragment);
    if (intervalle) {
      const debut = Math.min(Number(intervalle[1]), Number(intervalle[2]));
      const fin = Math.max(Number(intervalle[1]), Number(intervalle[2]));
      for (let page = debut; page <= fin; page += 1) pages.add(page);
    } else if (/^\d{1,4}$/.test(fragment)) {
      pages.add(Number(fragment));
    }
  }
  return pages;
}

function filtrerPages(texte, pagesCibles) {
  const pages = analyserPagesCibles(pagesCibles);
  if (pages.size === 0) return texte;
  const sections = String(texte || '').split(/(?=\[Page\s+\d+\])/i);
  const retenues = sections.filter((section) => {
    const match = /^\[Page\s+(\d+)\]/i.exec(section.trim());
    return match && pages.has(Number(match[1]));
  });
  return retenues.length ? retenues.join('\n\n') : texte;
}

function extraireIntervalleQuestions(cibles) {
  const texte = String(cibles || '');
  const match = /questions?\s*(?:n[°o]\s*)?(\d{1,5})\s*(?:[-aà]|jusqu(?:'|’)?a|jusqu(?:'|’)?à)\s*(\d{1,5})/i.exec(texte);
  if (!match) return null;
  return {
    debut: Math.min(Number(match[1]), Number(match[2])),
    fin: Math.max(Number(match[1]), Number(match[2])),
  };
}

function numeroQuestion(ligne) {
  const match = /^(?:question\s*)?(\d{1,5})\s*[-.):]/i.exec(ligne);
  return match ? Number(match[1]) : null;
}

function estChoix(ligne) {
  return /^(?:\(?)[A-Ha-h](?:\)|[.:;-])\s+/.test(ligne);
}

function estReponseOuCorrige(ligne) {
  return /^(?:r[eé]ponse|bonne\s+r[eé]ponse|corrig[eé]|solution|r)\s*[:.)-]/i.test(ligne);
}

function extraireSectionCorrige(texte) {
  const lignes = String(texte || '').split(/\r?\n/);
  const debut = lignes.findIndex((ligne) => /^corrig[ée]\s*$/i.test(normaliserLigne(ligne)));
  return debut === -1 ? '' : lignes.slice(debut).join('\n').trim();
}

function extraireBlocsQuestions(texte, cibles = '') {
  const intervalle = extraireIntervalleQuestions(cibles);
  const lignes = String(texte || '').split(/\r?\n/);
  const blocs = [];
  const lignesCorrige = [];
  let courant = null;
  let dansCorrige = false;

  const finaliser = () => {
    if (!courant) return;
    const contenu = courant.lignes.map(normaliserLigne).filter(Boolean);
    const nbChoix = contenu.filter(estChoix).length;
    const aReponse = contenu.some(estReponseOuCorrige);
    const dansIntervalle = !intervalle || (courant.numero !== null && courant.numero >= intervalle.debut && courant.numero <= intervalle.fin);
    if (dansIntervalle && (nbChoix >= 2 || aReponse || contenu.length >= 2)) blocs.push(contenu.join('\n'));
    courant = null;
  };

  for (const ligneBrute of lignes) {
    const ligne = normaliserLigne(ligneBrute);
    if (/^corrig[ée]\s*$/i.test(ligne)) {
      finaliser();
      dansCorrige = true;
      lignesCorrige.push(ligne);
      continue;
    }
    if (dansCorrige) {
      lignesCorrige.push(ligne);
      continue;
    }
    if (!ligne) {
      if (courant) courant.lignes.push('');
      continue;
    }
    const numero = numeroQuestion(ligne);
    if (numero !== null) {
      finaliser();
      courant = { numero, lignes: [ligne] };
    } else if (courant) {
      courant.lignes.push(ligne);
    }
  }
  finaliser();
  return [blocs.join('\n\n'), lignesCorrige.join('\n')].filter(Boolean).join('\n\n');
}

function preparerTextePourQuestions(texte, options = {}) {
  const textePages = filtrerPages(texte, options.pagesCibles);
  const cible = extraireBlocsQuestions(textePages, options.ciblesExtraction);
  let retenu = cible && cible.length >= 50 ? cible : textePages;
  const corrige = extraireSectionCorrige(texte);
  if (corrige && !extraireSectionCorrige(retenu)) retenu = `${retenu.trim()}\n\n${corrige}`;
  return {
    texte: retenu,
    cibleAppliquee: retenu !== texte,
    tailleInitiale: String(texte || '').length,
    tailleFinale: String(retenu || '').length,
  };
}

module.exports = {
  analyserPagesCibles,
  filtrerPages,
  extraireBlocsQuestions,
  preparerTextePourQuestions,
};
