const pool = require('../config/db');
const { extraireTexte } = require('./extraction.service');
const { parserQuestions, estFormatStructure } = require('./parseur.service');
const { extraireQuestionsIA, fournisseurConfigure } = require('./ia.service');
const { enregistrerQuestions } = require('./questions.service');
const { filtrerDoublons } = require('./doublons.service');
const { preparerTextePourQuestions } = require('./ciblage-extraction.service');

// Résout le rattachement (matière → niveau, sous-thème) d'une source, en
// retombant sur le sous-thème cible si la matière directe n'est pas renseignée.
async function resoudreRattachement(src) {
  let matiereId = src.matiere_id;
  if (!matiereId && src.sous_theme_cible_id) {
    const st = await pool.query('SELECT matiere_id FROM sous_themes WHERE id = $1', [src.sous_theme_cible_id]);
    matiereId = st.rows[0]?.matiere_id || null;
  }
  if (!matiereId) {
    return { erreur: 'Attribuez une matière (ou un sous-thème) à cette source avant de la traiter.' };
  }
  const matiere = await pool.query('SELECT niveau_id FROM matieres WHERE id = $1', [matiereId]);
  if (matiere.rows.length === 0) {
    return { erreur: 'Matière introuvable.' };
  }
  return {
    matiereId,
    niveauId: matiere.rows[0].niveau_id,
    sousThemeId: src.sous_theme_cible_id || null,
  };
}

// Traite une source : extraction du texte (natif ou OCR), puis
// restructuration — l'IA en priorité pour tout texte non structuré, le
// parseur déterministe pour JSON/CSV ou en repli — puis insertion des
// questions en file de validation.
//
// onProgression(etape, message) est appelé à chaque étape pour alimenter
// le suivi côté client. En cas d'échec, le statut de la source passe à
// 'echec' en base.
async function traiterSource(sourceId, onProgression = () => {}) {
  const source = await pool.query('SELECT * FROM sources WHERE id = $1', [sourceId]);
  if (source.rows.length === 0) {
    return { ok: false, statut: 404, erreur: 'Source introuvable' };
  }
  const src = source.rows[0];
  if (src.statut_traitement === 'traite') {
    return { ok: false, statut: 409, erreur: 'Cette source a déjà été traitée.' };
  }

  const marquerEchec = (message) =>
    pool.query(
      "UPDATE sources SET statut_traitement = 'echec', etape_traitement = 'termine', message_traitement = $1, traitement_maj_le = now() WHERE id = $2",
      [message || 'Traitement échoué', sourceId]
    );

  try {
    const rattachement = await resoudreRattachement(src);
    if (rattachement.erreur) {
      await marquerEchec(rattachement.erreur);
      return { ok: false, statut: 400, erreur: rattachement.erreur };
    }

    // Rapporte l'avancement au suivi en mémoire ET aux colonnes de
    // progression de la source en base.
    const rapporter = async (etape, message, details = {}) => {
      onProgression(etape, message, details);
      await pool.query(
        `UPDATE sources
         SET pages_total = COALESCE($1, pages_total),
             pages_traitees = COALESCE($2, pages_traitees),
             progression_pct = COALESCE($3, progression_pct),
             estimation_secondes = $4,
             etape_traitement = $5,
             message_traitement = $6,
             traitement_maj_le = now()
         WHERE id = $7`,
        [details.total || null, details.page || null, details.pourcentage || null,
          details.estimationSecondes ?? null, etape, message, sourceId]
      );
    };

    onProgression('extraction', 'Extraction du texte du document…');
    const extraction = await extraireTexte(src.chemin_stockage, rapporter);
    if (!extraction.texte) {
      await marquerEchec(extraction.erreur);
      return { ok: false, statut: 422, erreur: extraction.erreur };
    }

    onProgression('parsing', 'Analyse du contenu et détection des questions…');
    const ciblage = preparerTextePourQuestions(extraction.texte, {
      pagesCibles: src.pages_cibles,
      ciblesExtraction: src.cibles_extraction,
    });
    const texteAnalyse = ciblage.texte;
    if (ciblage.cibleAppliquee) {
      onProgression('ciblage', `Ciblage appliqué : ${ciblage.tailleFinale} caractères conservés sur ${ciblage.tailleInitiale}.`);
    }

    // JSON et CSV sont déjà propres : parsés tels quels (exact et gratuit).
    // Tout le reste (PDF, OCR, .txt, .md, .docx…) est restructuré par l'IA
    // quand un fournisseur est configuré, avec repli sur le parseur sinon.
    let questions = [];
    let modele = 'import-structure';

    if (estFormatStructure(texteAnalyse) || !fournisseurConfigure()) {
      questions = parserQuestions(texteAnalyse);
    } else {
      onProgression('ia', 'Restructuration du document par IA…');
      const extraites = await extraireQuestionsIA(texteAnalyse, {
        matiere_id: rattachement.matiereId,
        sous_theme_id: rattachement.sousThemeId,
        cibles_extraction: src.cibles_extraction || null,
        pages_cibles: src.pages_cibles || null,
      }, rapporter);
      if (extraites) {
        questions = extraites.questions;
        modele = `ia:${extraites.fournisseur}`;
      }
      if (questions.length === 0) {
        questions = parserQuestions(texteAnalyse);
      }
    }

    if (questions.length === 0) {
      await marquerEchec('Aucune question détectée dans ce fichier.');
      return { ok: false, statut: 422, erreur: 'Aucune question détectée dans ce fichier.' };
    }

    onProgression('enregistrement', 'Dédoublonnage et enregistrement…');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { uniques, doublons } = await filtrerDoublons(client, questions, rattachement.matiereId);
      await enregistrerQuestions(client, uniques, {
        niveauId: rattachement.niveauId,
        matiereId: rattachement.matiereId,
        sousThemeId: rattachement.sousThemeId,
        origine: 'import_ia',
        sourceId,
        modele,
        typeTraitement: 'import',
      });
      await client.query(
        'UPDATE sources SET statut_traitement = $1, nb_questions_extraites = $2 WHERE id = $3',
        ['traite', uniques.length, sourceId]
      );
      await client.query('COMMIT');
      return { ok: true, nb: uniques.length, nb_doublons: doublons.length, modele };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    await marquerEchec().catch(() => {});
    throw err;
  }
}

module.exports = { traiterSource };
