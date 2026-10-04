-- =====================================================================
-- MIGRATION : CONCOURS 100% QCM — sans anglais, sans épreuve rédigée
-- =====================================================================

-- Les concours administratifs sont des QCM (cases à cocher) : pas de
-- dissertation ni de commentaire composé, et pas d'épreuve d'anglais.

-- Retire l'anglais des compositions.
DELETE FROM sections_concours WHERE nom = 'Anglais';

-- Renomme la section littérature en Français (QCM de langue, pas de
-- commentaire composé).
UPDATE sections_concours SET nom = 'Français' WHERE nom = 'Français (Littérature)';

-- Rééquilibre les compositions BEPC à 50 questions (10 par section restante).
UPDATE sections_concours s
SET nombre_questions = 10
FROM concours c
WHERE s.concours_id = c.id
  AND c.niveau_id = (SELECT id FROM niveaux WHERE code = 'BEPC');
