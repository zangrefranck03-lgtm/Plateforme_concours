// Insertion d'un lot de questions dans la banque + journalisation des
// traitements IA associés. Partagé par l'import (origine 'import_ia') et
// la génération ciblée (origine 'generation_ia'). Doit être appelé dans
// une transaction ouverte par l'appelant (client fourni).
async function enregistrerQuestions(client, questions, options) {
  const {
    niveauId,
    matiereId,
    sousThemeId,
    concoursId,
    sessionConcoursId,
    origine,
    sourceId,
    modele,
    typeTraitement,
  } = options;

  const types = await client.query('SELECT id, code FROM types_question');
  const typeParCode = Object.fromEntries(types.rows.map((t) => [t.code, t.id]));
  const typeDefaut = typeParCode.qcm;

  for (const q of questions) {
    const typeQuestionId = q.type_question && typeParCode[q.type_question]
      ? typeParCode[q.type_question]
      : typeDefaut;

    const insere = await client.query(
      `INSERT INTO questions
         (niveau_id, matiere_id, sous_theme_id, concours_id, session_concours_id, type_question_id, difficulte,
          enonce, choix, type_reponse, reponse_correcte, explication,
          origine, source_id, page_source, doublon_probable_de, score_confiance, statut)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'en_attente')
       RETURNING id`,
      [
        niveauId,
        matiereId,
        sousThemeId || null,
        concoursId || null,
        sessionConcoursId || null,
        typeQuestionId,
        q.difficulte,
        q.enonce,
        q.choix ? JSON.stringify(q.choix) : null,
        q.type_reponse,
        q.reponse_correcte,
        q.explication,
        origine,
        sourceId || null,
        q.page_source || null,
        q.doublon_probable_de || null,
        q.score_confiance,
      ]
    );

    await client.query(
      `INSERT INTO traitements_ia (source_id, question_id, type_traitement, modele, resultat, score_confiance)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        sourceId || null,
        insere.rows[0].id,
        typeTraitement,
        modele,
        JSON.stringify({ enonce: q.enonce }),
        q.score_confiance,
      ]
    );
  }
}

module.exports = { enregistrerQuestions };
