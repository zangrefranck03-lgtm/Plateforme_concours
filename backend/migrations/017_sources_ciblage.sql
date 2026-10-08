-- =====================================================================
-- MIGRATION : CIBLAGE D'EXTRACTION — pages cibles + plage de questions
-- =====================================================================
-- Permet de restreindre l'extraction IA/parseur à certaines pages
-- (ex. "1-5, 8") ou à une plage de questions (ex. "questions 1 à 50")
-- d'un document importé.

ALTER TABLE sources ADD COLUMN IF NOT EXISTS cibles_extraction TEXT;
ALTER TABLE sources ADD COLUMN IF NOT EXISTS pages_cibles VARCHAR(60);
