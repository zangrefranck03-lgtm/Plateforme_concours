-- Adapte les moyens de paiement et la collecte du numéro au marché burkinabè.
-- À exécuter sur les bases déjà créées avant cette évolution.

ALTER TYPE moyen_paiement ADD VALUE IF NOT EXISTS 'telecel_money';
ALTER TYPE moyen_paiement ADD VALUE IF NOT EXISTS 'coris_money';

ALTER TABLE paiements
ADD COLUMN IF NOT EXISTS telephone_paiement VARCHAR(20);
