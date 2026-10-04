const pool = require('../config/db');
const { extraireTexte } = require('../services/extraction.service');
const { genererQuestionsIA } = require('../services/ia.service');
const { enregistrerQuestions } = require('../services/questions.service');
const { filtrerDoublons } = require('../services/doublons.service');

// Répartit un nombre total de questions entre plusieurs thèmes de façon
// aussi égale que possible.
function repartir(themes, nombre) {
  if (nombre <= themes.length) {
    return themes.slice(0, nombre).map((t) => ({ ...t, nb: 1 }));
  }
  const base = Math.floor(nombre / themes.length);
  let reste = nombre % themes.length;
  return themes.map((t) => ({ ...t, nb: base + (reste-- > 0 ? 1 : 0) }));
}

// GET /api/generation/lacunes — sous-thèmes classés par couverture
// croissante (les moins couverts en premier), pour cibler la génération.
async function lacunes(req, res) {
  try {
    const result = await pool.query(
      `SELECT st.id, st.nom, m.id AS matiere_id, m.nom AS matiere, n.id AS niveau_id, n.code AS niveau,
              COUNT(q.id) FILTER (WHERE q.statut = 'validee')::int AS nb_validees,
              COUNT(q.id)::int AS nb_questions
       FROM sous_themes st
       JOIN matieres m ON m.id = st.matiere_id
       JOIN niveaux n ON n.id = m.niveau_id
       LEFT JOIN questions q ON q.sous_theme_id = st.id
       GROUP BY st.id, st.nom, m.id, m.nom, n.id, n.code, n.ordre, m.ordre, st.ordre
       ORDER BY nb_validees ASC, n.ordre, m.ordre, st.ordre
       LIMIT 30`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors du calcul des lacunes :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// Charge le texte d'une source optionnelle (ancrage de la génération).
async function chargerTexteSource(source_id) {
  if (!source_id) return null;
  const source = await pool.query('SELECT * FROM sources WHERE id = $1', [source_id]);
  if (source.rows.length === 0) return null;
  const extraction = await extraireTexte(source.rows[0].chemin_stockage);
  return extraction.texte || null;
}

// POST /api/generation  { sous_theme_ids: [..] | sous_theme_id, source_id?, nombre? }
// Génère des questions sur un ou plusieurs sous-thèmes et les place en file
// de validation (répartition du total entre les thèmes choisis).
async function generer(req, res) {
  try {
    const { sous_theme_ids, sous_theme_id, source_id } = req.body;
    const nombre = Math.min(parseInt(req.body.nombre, 10) || 5, 50);
    const ids = (Array.isArray(sous_theme_ids) && sous_theme_ids.length
      ? sous_theme_ids
      : (sous_theme_id ? [sous_theme_id] : [])
    ).map(Number);
    if (ids.length === 0) {
      return res.status(400).json({ erreur: 'Champ obligatoire : sous_theme_ids (ou sous_theme_id).' });
    }

    const sousThemes = await pool.query(
      `SELECT st.id, st.nom, st.matiere_id, m.niveau_id
       FROM sous_themes st JOIN matieres m ON m.id = st.matiere_id
       WHERE st.id = ANY($1::int[])`,
      [ids]
    );
    if (sousThemes.rows.length === 0) {
      return res.status(404).json({ erreur: 'Sous-thèmes introuvables.' });
    }

    const texteSource = await chargerTexteSource(source_id);
    const themes = repartir(sousThemes.rows, nombre);
    const groupes = [];
    let fournisseurUtilise = null;

    for (const theme of themes) {
      const resultat = await genererQuestionsIA({
        sous_theme: theme.nom,
        matiere_id: theme.matiere_id,
        niveau_id: theme.niveau_id,
      }, texteSource, theme.nb);
      if (resultat === null) {
        return res.status(501).json({ erreur: 'Aucun fournisseur IA configuré. Définissez IA_PROVIDER et la clé associée dans backend/.env.' });
      }
      fournisseurUtilise = fournisseurUtilise || resultat.fournisseur;
      groupes.push({
        questions: resultat.questions,
        matiereId: theme.matiere_id,
        niveauId: theme.niveau_id,
        sousThemeId: theme.id,
      });
    }

    if (!groupes.some((g) => g.questions.length)) {
      return res.status(422).json({ erreur: 'Aucune question générée.' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let nb = 0;
      let nbDoublons = 0;
      for (const g of groupes) {
        const { uniques, doublons } = await filtrerDoublons(client, g.questions, g.matiereId);
        await enregistrerQuestions(client, uniques, {
          niveauId: g.niveauId,
          matiereId: g.matiereId,
          sousThemeId: g.sousThemeId,
          origine: 'generation_ia',
          sourceId: source_id || null,
          modele: `ia:${fournisseurUtilise}`,
          typeTraitement: 'generation',
        });
        nb += uniques.length;
        nbDoublons += doublons.length;
      }
      await client.query('COMMIT');
      res.status(201).json({
        nb,
        nb_doublons: nbDoublons,
        message: `${nb} question(s) générée(s), ${nbDoublons} doublon(s) ignoré(s), en attente de validation`,
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Erreur lors de la génération de questions :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/generation/concours  { concours_id, nombre_total? }
// Génère un concours blanc complet : mix des sections (Math, PC, SVT,
// Littérature/Philo, Culture générale, Psychotechnique) selon la
// composition définie pour le concours.
async function genererConcours(req, res) {
  try {
    const { concours_id, nombre_total } = req.body;
    const total = Math.min(parseInt(nombre_total, 10) || 50, 100);
    if (!concours_id) {
      return res.status(400).json({ erreur: 'Champ obligatoire : concours_id.' });
    }

    const concours = await pool.query('SELECT id, nom, niveau_id FROM concours WHERE id = $1', [concours_id]);
    if (concours.rows.length === 0) {
      return res.status(404).json({ erreur: 'Concours introuvable.' });
    }

    const sections = await pool.query(
      `SELECT id, nom, matiere_id, nombre_questions FROM sections_concours
       WHERE concours_id = $1 ORDER BY ordre`,
      [concours_id]
    );
    if (sections.rows.length === 0) {
      return res.status(422).json({ erreur: 'Ce concours n\'a pas de sections définies.' });
    }

    // Proportionne la composition si nombre_total diffère de la somme.
    const somme = sections.rows.reduce((acc, s) => acc + s.nombre_questions, 0);
    const facteur = total / (somme || total);

    const groupes = [];
    let fournisseurUtilise = null;
    for (const section of sections.rows) {
      if (!section.matiere_id) continue;
      const nb = Math.max(1, Math.round(section.nombre_questions * facteur));
      const resultat = await genererQuestionsIA({
        sous_theme: section.nom,
        matiere_id: section.matiere_id,
        niveau_id: concours.rows[0].niveau_id,
        type_question: section.nom === 'Psychotechnique' ? 'suite_logique' : undefined,
      }, null, nb);
      if (resultat === null) {
        return res.status(501).json({ erreur: 'Aucun fournisseur IA configuré. Définissez IA_PROVIDER et la clé associée dans backend/.env.' });
      }
      fournisseurUtilise = fournisseurUtilise || resultat.fournisseur;
      groupes.push({
        questions: resultat.questions,
        matiereId: section.matiere_id,
        niveauId: concours.rows[0].niveau_id,
        sousThemeId: null,
        concoursId: Number(concours_id),
      });
    }

    if (!groupes.some((g) => g.questions.length)) {
      return res.status(422).json({ erreur: 'Aucune question générée.' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let nb = 0;
      let nbDoublons = 0;
      for (const g of groupes) {
        const { uniques, doublons } = await filtrerDoublons(client, g.questions, g.matiereId);
        await enregistrerQuestions(client, uniques, {
          niveauId: g.niveauId,
          matiereId: g.matiereId,
          sousThemeId: null,
          concoursId: g.concoursId,
          origine: 'generation_ia',
          sourceId: null,
          modele: `ia:${fournisseurUtilise}`,
          typeTraitement: 'generation',
        });
        nb += uniques.length;
        nbDoublons += doublons.length;
      }
      await client.query('COMMIT');
      res.status(201).json({
        nb,
        nb_doublons: nbDoublons,
        message: `${nb} question(s) générée(s) pour le concours, en attente de validation`,
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Erreur lors de la génération du concours :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { lacunes, generer, genererConcours };
