const pool = require('../config/db');

const SEUIL_EXPERT_TENTATIVES = 20;
const SEUIL_EXPERT_TAUX = 0.9;

// Vérifie tous les critères de badges pour un utilisateur et attribue
// ceux qui sont nouvellement atteints (idempotent — ne les attribue
// jamais deux fois). Retourne la liste des badges NOUVELLEMENT obtenus,
// pour permettre au frontend d'afficher une animation de déblocage.
//
// Volontairement en logique applicative plutôt qu'en trigger SQL : les
// critères sont variés (cumuls, taux, existence) et plus lisibles/faciles
// à faire évoluer ici qu'en PL/pgSQL.
async function verifierEtAttribuerBadges(utilisateurId) {
  const nouveaux = [];

  const catalogue = await pool.query('SELECT id, code, nom, icone, description FROM badges');
  const badgeParCode = {};
  catalogue.rows.forEach((b) => { badgeParCode[b.code] = b; });

  async function attribuerSansMatiere(code) {
    const badge = badgeParCode[code];
    if (!badge) return;
    const res = await pool.query(
      `INSERT INTO utilisateur_badges (utilisateur_id, badge_id)
       VALUES ($1, $2)
       ON CONFLICT (utilisateur_id, badge_id) WHERE matiere_id IS NULL DO NOTHING
       RETURNING id`,
      [utilisateurId, badge.id]
    );
    if (res.rows.length > 0) nouveaux.push({ code: badge.code, nom: badge.nom, icone: badge.icone });
  }

  async function attribuerAvecMatiere(code, matiereId, matiereNom) {
    const badge = badgeParCode[code];
    if (!badge) return;
    const res = await pool.query(
      `INSERT INTO utilisateur_badges (utilisateur_id, badge_id, matiere_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (utilisateur_id, badge_id, matiere_id) WHERE matiere_id IS NOT NULL DO NOTHING
       RETURNING id`,
      [utilisateurId, badge.id, matiereId]
    );
    if (res.rows.length > 0) {
      nouveaux.push({ code: badge.code, nom: `${badge.nom} en ${matiereNom}`, icone: badge.icone });
    }
  }

  // 1. Questions réussies (cumul)
  const { rows: [{ total_reussites }] } = await pool.query(
    `SELECT COALESCE(SUM(nb_reussites), 0)::int AS total_reussites
     FROM progression_utilisateur WHERE utilisateur_id = $1`,
    [utilisateurId]
  );
  if (total_reussites >= 1) await attribuerSansMatiere('premier_pas');
  if (total_reussites >= 100) await attribuerSansMatiere('cent_questions');
  if (total_reussites >= 500) await attribuerSansMatiere('cinq_cent_questions');

  // 2. Série
  const gam = await pool.query(
    'SELECT serie_jours_consecutifs FROM gamification_utilisateur WHERE utilisateur_id = $1',
    [utilisateurId]
  );
  const serie = gam.rows[0]?.serie_jours_consecutifs || 0;
  if (serie >= 7) await attribuerSansMatiere('serie_7');
  if (serie >= 30) await attribuerSansMatiere('serie_30');

  // 3. Expert par matière
  const experts = await pool.query(
    `SELECT m.id, m.nom,
            SUM(pu.nb_reussites)::int AS reussites,
            SUM(pu.nb_reussites + pu.nb_echecs)::int AS tentatives
     FROM progression_utilisateur pu
     JOIN questions q ON q.id = pu.question_id
     JOIN matieres m ON m.id = q.matiere_id
     WHERE pu.utilisateur_id = $1
     GROUP BY m.id, m.nom
     HAVING SUM(pu.nb_reussites + pu.nb_echecs) >= $2`,
    [utilisateurId, SEUIL_EXPERT_TENTATIVES]
  );
  for (const m of experts.rows) {
    if (m.reussites / m.tentatives >= SEUIL_EXPERT_TAUX) {
      await attribuerAvecMatiere('expert_matiere', m.id, m.nom);
    }
  }

  // 4. Examens
  const { rows: [{ nb_examens }] } = await pool.query(
    `SELECT COUNT(*)::int AS nb_examens FROM examens_blancs WHERE utilisateur_id = $1 AND statut = 'termine'`,
    [utilisateurId]
  );
  if (nb_examens >= 1) await attribuerSansMatiere('premier_examen');

  const sansFaute = await pool.query(
    `SELECT id FROM examens_blancs WHERE utilisateur_id = $1 AND statut = 'termine' AND note >= bareme LIMIT 1`,
    [utilisateurId]
  );
  if (sansFaute.rows.length > 0) await attribuerSansMatiere('sans_faute');

  return nouveaux;
}

module.exports = { verifierEtAttribuerBadges };
