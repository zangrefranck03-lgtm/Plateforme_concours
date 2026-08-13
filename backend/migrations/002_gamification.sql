-- =====================================================================
-- MIGRATION : GAMIFICATION (XP + séries quotidiennes)
-- À exécuter une seule fois sur une base déjà initialisée avec schema.sql.
-- Idempotent : peut être relancé sans casser une base déjà migrée.
-- =====================================================================

CREATE TABLE IF NOT EXISTS gamification_utilisateur (
    utilisateur_id           UUID PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
    xp_total                 INTEGER NOT NULL DEFAULT 0,
    serie_jours_consecutifs  INTEGER NOT NULL DEFAULT 0,
    date_derniere_activite   DATE,
    date_maj                 TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- XP : +10 par bonne réponse (0 sinon — volontairement simple et lisible,
-- affinable plus tard sans casser l'existant).
-- Série : +1 si dernière activité = hier, remise à 1 si absence d'un jour
-- ou plus, inchangée si déjà compté aujourd'hui.
CREATE OR REPLACE FUNCTION fn_maj_gamification() RETURNS TRIGGER AS $$
DECLARE
    v_gain_xp INTEGER;
BEGIN
    v_gain_xp := CASE WHEN NEW.est_correcte THEN 10 ELSE 0 END;

    INSERT INTO gamification_utilisateur (utilisateur_id, xp_total, serie_jours_consecutifs, date_derniere_activite)
    VALUES (NEW.utilisateur_id, v_gain_xp, 1, CURRENT_DATE)
    ON CONFLICT (utilisateur_id) DO UPDATE
    SET xp_total = gamification_utilisateur.xp_total + v_gain_xp,
        serie_jours_consecutifs = CASE
            WHEN gamification_utilisateur.date_derniere_activite = CURRENT_DATE
                THEN gamification_utilisateur.serie_jours_consecutifs
            WHEN gamification_utilisateur.date_derniere_activite = CURRENT_DATE - INTERVAL '1 day'
                THEN gamification_utilisateur.serie_jours_consecutifs + 1
            ELSE 1
        END,
        date_derniere_activite = CURRENT_DATE,
        date_maj = now();

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tentatives_maj_gamification ON tentatives_questions;
CREATE TRIGGER trg_tentatives_maj_gamification
AFTER INSERT ON tentatives_questions
FOR EACH ROW EXECUTE FUNCTION fn_maj_gamification();
