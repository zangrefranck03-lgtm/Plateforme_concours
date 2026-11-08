-- Métadonnées nécessaires à la relecture humaine des imports.
ALTER TABLE questions
  ADD COLUMN IF NOT EXISTS doublon_probable_de UUID REFERENCES questions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_questions_doublon_probable
  ON questions(doublon_probable_de);

ALTER TABLE sources
  ADD COLUMN IF NOT EXISTS avertissements_extraction JSONB NOT NULL DEFAULT '[]'::jsonb;
