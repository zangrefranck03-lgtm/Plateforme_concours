-- =====================================================================
-- MIGRATION : STATUT « À TRAITER » DISTINCT DE « EN COURS »
-- Une source fraîchement importée n'est pas en cours de traitement : elle
-- est « à traiter ». 'en_cours' ne désigne plus que le traitement réel.
-- À appliquer en 3 requêtes séparées : la valeur ajoutée à l'enum doit
-- être commitée avant de pouvoir être utilisée.
-- =====================================================================

-- 1. Nouvelle valeur d'enum.
ALTER TYPE statut_traitement_source ADD VALUE IF NOT EXISTS 'a_traiter';

-- 2. Les nouvelles sources naissent « à traiter ».
ALTER TABLE sources ALTER COLUMN statut_traitement SET DEFAULT 'a_traiter';

-- 3. Repasse les sources bloquées (jamais démarrées) en « à traiter ».
UPDATE sources
SET statut_traitement = 'a_traiter'
WHERE statut_traitement = 'en_cours'
  AND traitement_demarre_le IS NULL;
