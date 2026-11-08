const pool = require('../config/db');
const fs = require('node:fs/promises');
const path = require('node:path');
const dossierUploads = path.resolve(process.cwd(), 'uploads');

// GET /api/sources?statut_traitement=&matiere_id=
async function listerSources(req, res) {
  try {
    const { statut_traitement, matiere_id } = req.query;
    const conditions = [];
    const params = [];

    if (statut_traitement) {
      params.push(statut_traitement);
      conditions.push(`statut_traitement = $${params.length}`);
    }
    if (matiere_id) {
      params.push(matiere_id);
      conditions.push(`matiere_id = $${params.length}`);
    }
    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
            `SELECT id, type, nom_fichier, fondateur_id, matiere_id, sous_theme_cible_id,
              cibles_extraction, pages_cibles, statut_traitement, nb_questions_extraites, date_import
       FROM sources ${whereSql} ORDER BY date_import DESC`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erreur lors de la récupération des sources :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// POST /api/sources — enregistre une nouvelle source à traiter.
// IMPORTANT : cette route enregistre uniquement les métadonnées. Le dépôt
// effectif du fichier (upload vers un stockage) et son traitement par le
// pipeline IA (OCR, classification, génération de questions) ne sont PAS
// implémentés ici — ils nécessitent un espace de stockage de fichiers et
// les clés API des fournisseurs IA, qui restent à mettre en place.
async function creerSource(req, res) {
  let fichierSauvegarde = null;
  try {
    const { type, nom_fichier, chemin_stockage, matiere_id, sous_theme_cible_id, cibles_extraction, pages_cibles } = req.body;
    fichierSauvegarde = req.file?.path || null;
    const nomFichier = req.file?.originalname || nom_fichier;
    if (!type || !nomFichier) {
      if (fichierSauvegarde) await fs.unlink(fichierSauvegarde).catch(() => {});
      return res.status(400).json({ erreur: 'Champs obligatoires : type, nom_fichier' });
    }
    const result = await pool.query(
      `INSERT INTO sources (type, nom_fichier, chemin_stockage, fondateur_id, matiere_id, sous_theme_cible_id, cibles_extraction, pages_cibles)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [type, nomFichier, fichierSauvegarde || chemin_stockage || null, req.user.id, matiere_id || null,
        sous_theme_cible_id || null, cibles_extraction || null, pages_cibles || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (fichierSauvegarde) await fs.unlink(fichierSauvegarde).catch(() => {});
    console.error('Erreur lors de la création de la source :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

// PATCH /api/sources/:id — met à jour le statut de traitement (utilisé
// pour l'instant manuellement ; sera appelé automatiquement par le
// pipeline IA une fois celui-ci construit).
async function modifierSource(req, res) {
  try {
    const { id } = req.params;
    const { statut_traitement, nb_questions_extraites, matiere_id, sous_theme_cible_id, cibles_extraction, pages_cibles } = req.body;
    if (statut_traitement === undefined && nb_questions_extraites === undefined && matiere_id === undefined && sous_theme_cible_id === undefined && cibles_extraction === undefined && pages_cibles === undefined) {
      return res.status(400).json({ erreur: 'Rien à modifier : matière, ciblage, statut ou nombre de questions requis' });
    }

    const sets = [];
    const params = [];
    if (statut_traitement !== undefined) {
      params.push(statut_traitement);
      sets.push(`statut_traitement = $${params.length}`);
    }
    if (nb_questions_extraites !== undefined) {
      params.push(nb_questions_extraites);
      sets.push(`nb_questions_extraites = $${params.length}`);
    }
    if (matiere_id !== undefined) {
      params.push(matiere_id || null);
      sets.push(`matiere_id = $${params.length}`);
    }
    if (sous_theme_cible_id !== undefined) {
      params.push(sous_theme_cible_id || null);
      sets.push(`sous_theme_cible_id = $${params.length}`);
    }
    if (cibles_extraction !== undefined) {
      params.push(cibles_extraction || null);
      sets.push(`cibles_extraction = $${params.length}`);
    }
    if (pages_cibles !== undefined) {
      params.push(pages_cibles || null);
      sets.push(`pages_cibles = $${params.length}`);
    }
    params.push(id);

    const result = await pool.query(
      `UPDATE sources SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ erreur: 'Source introuvable' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Erreur lors de la modification de la source :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

async function apercuSource(req, res) {
  try {
    const result = await pool.query('SELECT chemin_stockage, type FROM sources WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ erreur: 'Source introuvable' });
    const source = result.rows[0];
    if (source.type !== 'pdf' || !source.chemin_stockage) {
      return res.status(404).json({ erreur: 'Aperçu PDF indisponible pour cette source' });
    }
    const cheminSource = path.resolve(source.chemin_stockage);
    const cheminRelatif = path.relative(dossierUploads, cheminSource);
    if (cheminRelatif.startsWith('..') || path.isAbsolute(cheminRelatif)) {
      return res.status(403).json({ erreur: 'Aperçu source non autorisé' });
    }
    return res.sendFile(cheminSource, { headers: { 'Content-Disposition': 'inline' } }, (err) => {
      if (err && !res.headersSent) {
        console.error('Erreur lors de l’envoi de l’aperçu source :', err);
        res.status(err.statusCode || 500).json({ erreur: 'Aperçu source indisponible' });
      }
    });
  } catch (err) {
    console.error('Erreur lors de la lecture de l’aperçu source :', err);
    res.status(500).json({ erreur: 'Erreur serveur' });
  }
}

module.exports = { listerSources, creerSource, modifierSource, apercuSource };
