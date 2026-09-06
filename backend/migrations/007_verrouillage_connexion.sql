-- Anti brute-force sur la connexion : compteur d'échecs consécutifs et
-- verrouillage temporaire du compte (5 échecs -> 15 minutes), section 17
-- du cahier des charges (protection contre les accès non autorisés).
-- À exécuter sur les bases déjà créées avant cette évolution.

ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS echecs_connexion INTEGER NOT NULL DEFAULT 0;
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS verrouille_jusqua TIMESTAMPTZ;
