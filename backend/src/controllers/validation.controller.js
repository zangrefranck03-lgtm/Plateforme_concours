const pool = require('../config/db');
const { controlerQuestion } = require('../utils/controle-question');

const CHAMPS_MODIFIABLES = ['enonce', 'choix', 'type_reponse', 'reponse_correcte', 'explication', 'sous_theme_id', 'difficulte', 'page_source'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// GET /api/validation/file — questions en attente, groupées implicitement
// par matière/sous-thème côté frontend. Inclut le contenu complet pour que
// l'admin décide sans requête supplémentaire.
async function fileAttente(req, res) {
  try {
    const { matiere_id, sous_theme_id, origine } = req.query;
    const conditions = [`q.statut IN ('en_attente', 'modifiee')`];
    const params = [];

    if (matiere_id) {
      params.push(matiere_id);
      conditions.push(`q.matiere_id = $${params.length}`);
    }
    if (sous_theme_id) {
      params.push(sous_theme_id);
      conditions.push(`q.sous_theme_id = $${params.length}`);
    }
    if (origine) {
      params.push(origine);
      conditions.push(`q.origine = $${params.length}`);
    }

    const sql = `
      SELECT q.id, q.enonce, q.choix, q.type_reponse, q.reponse_correcte, q.explication,
             q.origine, q.statut, q.score_confiance, q.page_source, q.date_creation,
             q.source_id, q.doublon_probable_de, qd.enonce AS doublon_enonce,
             n.code AS niveau, m.nom AS matiere, st.nom AS sous_theme,
             s.nom_fichier AS source_fichier,
             (s.chemin_stockage ILIKE '%.pdf') AS source_est_pdf
      FROM questions q
      JOIN niveaux n ON n.id = q.niveau_id
      JOIN matieres m ON m.id = q.matiere_id
      LEFT JOIN sous_themes st ON st.id = q.sous_theme_id
      LEFT JOIN sources s ON s.id = q.source_id
      LEFT JOIN questions qd ON qd.id = q.doublon_probable_de
      WHERE ${conditions.join(' AND ')}
      ORDER BY q.date_creation ASC
    `;
    const result = await pool.query(sql, params);
    res.json(result.rows.map((question) => ({
      ...question,
      problemes: controlerQuestion(question),
    })));
  } catch (err) {
    console.error('Erreur lors de la récupération de la file de validation :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

async function verifierEligible(id) {
  const result = await pool.query(
    'SELECT statut, enonce, choix, type_reponse, reponse_correcte FROM questions WHERE id = $1',
    [id]
  );
  if (result.rows.length === 0) return { existe: false };
  const eligible = ['en_attente', 'modifiee'].includes(result.rows[0].statut);
  return {
    existe: true,
    eligible,
    statutActuel: result.rows[0].statut,
    question: result.rows[0],
  };
}

// POST /api/validation/:id/valider  { admin_id }
// ✅ La question rejoint la banque définitive.
async function valider(req, res) {
  let client;
  try {
    const { id } = req.params;
    const adminId = req.user.id;

    client = await pool.connect();
    await client.query('BEGIN');
    const check = await client.query(
      'SELECT statut, enonce, choix, type_reponse, reponse_correcte FROM questions WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (!check.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erreur: 'Question introuvable' });
    }
    const question = check.rows[0];
    if (!['en_attente', 'modifiee'].includes(question.statut)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ erreur: `Question déjà au statut '${question.statut}'` });
    }
    if (!String(question.reponse_correcte || '').trim()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ erreur: 'Renseignez la réponse correcte avant de valider cette question.' });
    }
    const problemes = controlerQuestion(question);
    if (problemes.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ erreur: problemes.join(' '), problemes });
    }

    const result = await client.query(
      `UPDATE questions SET statut = 'validee', valide_par = $1, date_validation = now(), date_maj = now()
       WHERE id = $2 AND statut IN ('en_attente', 'modifiee') RETURNING *`,
      [adminId, id]
    );
    if (!result.rows.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ erreur: 'Cette question a déjà été traitée.' });
    }
    await client.query('COMMIT');
    res.json(result.rows[0]);
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('Erreur lors de la validation de la question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    if (client) client.release();
  }
}

// POST /api/validation/valider-en-masse { ids: [...] }
async function validerMasse(req, res) {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 1000
    || ids.some((id) => typeof id !== 'string' || !UUID.test(id))
    || new Set(ids).size !== ids.length) {
    return res.status(400).json({ erreur: 'Fournissez entre 1 et 1000 identifiants de question uniques et valides.' });
  }

  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const result = await client.query(
      'SELECT id, statut, enonce, choix, type_reponse, reponse_correcte FROM questions WHERE id = ANY($1::uuid[]) FOR UPDATE',
      [ids]
    );
    if (result.rows.length !== ids.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ erreur: 'Une ou plusieurs questions sont introuvables.' });
    }

    const nonEligibles = result.rows.filter((question) => !['en_attente', 'modifiee'].includes(question.statut));
    if (nonEligibles.length) {
      await client.query('ROLLBACK');
      return res.status(409).json({ erreur: `${nonEligibles.length} question(s) ne sont plus en attente de validation.` });
    }
    const sansReponse = result.rows.filter((question) => !String(question.reponse_correcte || '').trim());
    if (sansReponse.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        erreur: `${sansReponse.length} question(s) n'ont pas de réponse correcte; aucune question n'a été validée.`,
        sans_reponse: sansReponse.length,
      });
    }
    const invalides = result.rows.filter((question) => controlerQuestion(question).length);
    if (invalides.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        erreur: `${invalides.length} question(s) ont des erreurs; aucune question n'a été validée.`,
        invalides: invalides.map((question) => question.id),
      });
    }

    const validees = await client.query(
      `UPDATE questions
       SET statut = 'validee', valide_par = $1, date_validation = now(), date_maj = now()
       WHERE id = ANY($2::uuid[])
       RETURNING id`,
      [req.user.id, ids]
    );
    await client.query('COMMIT');
    res.json({ validees: validees.rowCount });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('Erreur lors de la validation en masse :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  } finally {
    if (client) client.release();
  }
}

// PATCH /api/validation/:id/modifier  { enonce?, choix?, reponse_correcte?, ... }
// ✏️ Correction manuelle avant validation — la question repasse par la file
// (statut 'modifiee') pour une validation finale explicite.
async function modifier(req, res) {
  try {
    const { id } = req.params;
    const champsRecus = Object.keys(req.body).filter((c) => CHAMPS_MODIFIABLES.includes(c));

    const check = await verifierEligible(id);
    if (!check.existe) return res.status(404).json({ erreur: 'Question introuvable' });
    if (!check.eligible) {
      return res.status(409).json({ erreur: `Question déjà au statut '${check.statutActuel}'` });
    }
    if (champsRecus.length === 0) {
      return res.status(400).json({ erreur: 'Aucun champ modifiable fourni' });
    }

    if (champsRecus.includes('enonce') && !String(req.body.enonce ?? '').trim()) {
      return res.status(400).json({ erreur: 'L’énoncé ne peut pas être vide.' });
    }
    const choix = champsRecus.includes('choix') ? req.body.choix : check.question.choix;
    if (choix && typeof req.body.reponse_correcte === 'string') {
      req.body.reponse_correcte = req.body.reponse_correcte
        .toUpperCase()
        .split(',')
        .map((reponse) => reponse.trim())
        .filter(Boolean)
        .join(',');
      req.body.type_reponse = req.body.reponse_correcte.includes(',') ? 'multiple' : 'unique';
      if (!champsRecus.includes('type_reponse')) champsRecus.push('type_reponse');
    }

    const sets = champsRecus.map((champ, i) => `${champ} = $${i + 1}`);
    const valeurs = champsRecus.map((champ) => {
      const valeur = req.body[champ];
      return champ === 'reponse_correcte' && typeof valeur === 'string'
        ? valeur.trim() || null
        : valeur;
    });
    valeurs.push(id);

    const result = await pool.query(
      `UPDATE questions SET ${sets.join(', ')}, statut = 'modifiee', date_maj = now()
       WHERE id = $${valeurs.length} AND statut IN ('en_attente', 'modifiee') RETURNING *`,
      valeurs
    );
    if (!result.rows.length) return res.status(409).json({ erreur: 'Cette question a déjà été traitée.' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la modification de la question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/validation/:id/rejeter  { admin_id }
// ❌ La question n'entre pas dans la banque.
async function rejeter(req, res) {
  try {
    const { id } = req.params;
    const adminId = req.user.id;

    const check = await verifierEligible(id);
    if (!check.existe) return res.status(404).json({ erreur: 'Question introuvable' });
    if (!check.eligible) {
      return res.status(409).json({ erreur: `Question déjà au statut '${check.statutActuel}'` });
    }

    const result = await pool.query(
      `UPDATE questions SET statut = 'rejetee', valide_par = $1, date_validation = now(), date_maj = now()
       WHERE id = $2 AND statut IN ('en_attente', 'modifiee') RETURNING *`,
      [adminId, id]
    );
    if (!result.rows.length) return res.status(409).json({ erreur: 'Cette question a déjà été traitée.' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors du rejet de la question :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { fileAttente, valider, validerMasse, modifier, rejeter };
