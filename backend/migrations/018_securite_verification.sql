-- Anti brute-force du code de vérification e-mail, PAR COMPTE.
-- (Le limiteur par IP ne suffit pas : un code à 6 chiffres n'a que 10^6 valeurs.)
-- À exécuter sur une base existante ; une base neuve créée via schema.sql l'inclut déjà.
ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS echecs_verification INTEGER NOT NULL DEFAULT 0;
