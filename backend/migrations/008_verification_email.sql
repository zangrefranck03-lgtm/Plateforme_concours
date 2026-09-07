-- Vérification de l'email à l'inscription : le compte reste marqué
-- non vérifié tant que le code à 6 chiffres n'a pas été saisi. Le code
-- est stocké sous forme de hachage bcrypt, jamais en clair.
-- À exécuter sur les bases déjà créées avant cette évolution.

ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS email_verifie BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS code_verification VARCHAR(100);
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS code_expire_le TIMESTAMPTZ;
