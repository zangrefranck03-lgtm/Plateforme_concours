-- Remplace MTN (opérateur absent du Burkina Faso) par Wave dans les
-- moyens de paiement Mobile Money.
-- PostgreSQL ne permet pas de supprimer une valeur d'enum : on recrée le
-- type sans 'mtn_money'. À exécuter une seule fois, sur une base existante.

CREATE TYPE moyen_paiement_nouveau AS ENUM (
    'orange_money', 'moov_money', 'wave_money', 'telecel_money', 'coris_money', 'carte_bancaire'
);

ALTER TABLE paiements
    ALTER COLUMN moyen_paiement TYPE moyen_paiement_nouveau
    USING (moyen_paiement::text::moyen_paiement_nouveau);

DROP TYPE moyen_paiement;

ALTER TYPE moyen_paiement_nouveau RENAME TO moyen_paiement;
