-- =====================================================================
-- MIGRATION : MATIÈRES DE DÉPART POUR LE BAC
-- Idempotent (ON CONFLICT DO NOTHING) — n'écrase rien si déjà présent.
-- Rien pour la Licence : les matières varient trop selon la filière,
-- à ajouter au cas par cas depuis l'écran admin "Matières".
-- =====================================================================

INSERT INTO matieres (niveau_id, nom, ordre)
SELECT id, m.nom, m.ordre
FROM niveaux, (VALUES
    ('Français', 1), ('Mathématiques', 2), ('Philosophie', 3),
    ('Histoire-Géographie', 4), ('Anglais', 5), ('Physique-Chimie', 6),
    ('SVT', 7), ('Culture générale', 8)
) AS m(nom, ordre)
WHERE niveaux.code = 'BAC'
ON CONFLICT (niveau_id, nom) DO NOTHING;
