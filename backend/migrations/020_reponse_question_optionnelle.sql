-- Les imports peuvent placer une question sans corrigé dans la file humaine.
-- Une question ne peut toutefois pas rejoindre la banque validée sans réponse.
ALTER TABLE questions
  ALTER COLUMN reponse_correcte DROP NOT NULL;

ALTER TABLE questions
  ADD CONSTRAINT questions_validee_avec_reponse
  CHECK (statut <> 'validee' OR NULLIF(BTRIM(reponse_correcte), '') IS NOT NULL);
