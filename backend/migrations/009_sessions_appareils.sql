-- Limitation à 2 appareils simultanés par compte : table des sessions
-- actives. Chaque connexion crée une session (jti embarqué dans le JWT) ;
-- une 3e connexion désactive la session la plus ancienne.
-- À exécuter sur les bases déjà créées avant cette évolution.

CREATE TABLE IF NOT EXISTS sessions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id    UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    jti               VARCHAR(64) NOT NULL UNIQUE,
    appareil          VARCHAR(255),
    cree_le           TIMESTAMPTZ NOT NULL DEFAULT now(),
    actif             BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_sessions_utilisateur ON sessions(utilisateur_id) WHERE actif;
