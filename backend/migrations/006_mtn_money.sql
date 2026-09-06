-- Ajoute MTN Mobile Money aux moyens de paiement (section 15 du cahier
-- des charges : Orange Money, Moov Money, MTN Mobile Money).
-- À exécuter sur les bases déjà créées avant cette évolution.

ALTER TYPE moyen_paiement ADD VALUE IF NOT EXISTS 'mtn_money';
