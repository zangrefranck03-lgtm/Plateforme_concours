-- =====================================================================
-- MIGRATION : SOUS-THÈMES DE DÉPART (BEPC + BAC)
-- Thèmes récurrents des examens/concours burkinabè, par matière.
-- Idempotent (ON CONFLICT DO NOTHING) — n'écrase rien si déjà présent.
-- =====================================================================

INSERT INTO sous_themes (matiere_id, nom, ordre)
SELECT m.id, v.nom, v.ordre
FROM (VALUES
    -- BEPC — Français
    ('BEPC', 'Français', 'Étude de texte', 1),
    ('BEPC', 'Français', 'Grammaire et conjugaison', 2),
    ('BEPC', 'Français', 'Orthographe et vocabulaire', 3),
    ('BEPC', 'Français', 'Texte argumentatif', 4),
    ('BEPC', 'Français', 'Résumé et contraction de texte', 5),
    ('BEPC', 'Français', 'Commentaire composé', 6),
    -- BEPC — Mathématiques
    ('BEPC', 'Mathématiques', 'Calcul numérique et littéral', 1),
    ('BEPC', 'Mathématiques', 'Équations et inéquations', 2),
    ('BEPC', 'Mathématiques', 'Fonctions affines et linéaires', 3),
    ('BEPC', 'Mathématiques', 'Théorème de Thalès et de Pythagore', 4),
    ('BEPC', 'Mathématiques', 'Trigonométrie', 5),
    ('BEPC', 'Mathématiques', 'Statistiques et probabilités', 6),
    ('BEPC', 'Mathématiques', 'Vecteurs et repérage', 7),
    -- BEPC — Histoire-Géographie
    ('BEPC', 'Histoire-Géographie', 'Histoire du Burkina Faso', 1),
    ('BEPC', 'Histoire-Géographie', 'Les deux guerres mondiales', 2),
    ('BEPC', 'Histoire-Géographie', 'Décolonisation et indépendances africaines', 3),
    ('BEPC', 'Histoire-Géographie', 'Géographie physique du Burkina Faso', 4),
    ('BEPC', 'Histoire-Géographie', 'Géographie humaine et économique du Burkina Faso', 5),
    ('BEPC', 'Histoire-Géographie', 'Éducation civique et institutions', 6),
    -- BEPC — SVT
    ('BEPC', 'SVT', 'La cellule et les tissus', 1),
    ('BEPC', 'SVT', 'Reproduction humaine', 2),
    ('BEPC', 'SVT', 'Génétique et hérédité', 3),
    ('BEPC', 'SVT', 'Nutrition et digestion', 4),
    ('BEPC', 'SVT', 'Santé, hygiène et grandes maladies', 5),
    ('BEPC', 'SVT', 'Écologie et environnement', 6),
    ('BEPC', 'SVT', 'Géologie et sols', 7),
    -- BEPC — Culture générale
    ('BEPC', 'Culture générale', 'Actualité nationale et internationale', 1),
    ('BEPC', 'Culture générale', 'Institutions du Burkina Faso', 2),
    ('BEPC', 'Culture générale', 'Citoyenneté et valeurs civiques', 3),
    ('BEPC', 'Culture générale', 'Enjeux de développement', 4),
    -- BEPC — Anglais
    ('BEPC', 'Anglais', 'Grammaire anglaise', 1),
    ('BEPC', 'Anglais', 'Vocabulaire courant', 2),
    ('BEPC', 'Anglais', 'Compréhension de texte', 3),
    ('BEPC', 'Anglais', 'Expression écrite', 4),
    -- BAC — Français
    ('BAC', 'Français', 'Dissertation littéraire', 1),
    ('BAC', 'Français', 'Commentaire composé', 2),
    ('BAC', 'Français', 'Résumé et discussion', 3),
    ('BAC', 'Français', 'Étude de texte argumentatif', 4),
    ('BAC', 'Français', 'Œuvres au programme', 5),
    ('BAC', 'Français', 'Grammaire et stylistique', 6),
    -- BAC — Mathématiques
    ('BAC', 'Mathématiques', 'Limites et continuité', 1),
    ('BAC', 'Mathématiques', 'Dérivation et étude de fonctions', 2),
    ('BAC', 'Mathématiques', 'Primitives et intégrales', 3),
    ('BAC', 'Mathématiques', 'Fonctions logarithme et exponentielle', 4),
    ('BAC', 'Mathématiques', 'Suites numériques', 5),
    ('BAC', 'Mathématiques', 'Probabilités et dénombrement', 6),
    ('BAC', 'Mathématiques', 'Nombres complexes', 7),
    ('BAC', 'Mathématiques', 'Géométrie dans l''espace', 8),
    -- BAC — Philosophie
    ('BAC', 'Philosophie', 'La conscience et l''inconscient', 1),
    ('BAC', 'Philosophie', 'La liberté et la responsabilité', 2),
    ('BAC', 'Philosophie', 'Le travail et la technique', 3),
    ('BAC', 'Philosophie', 'L''État et le pouvoir', 4),
    ('BAC', 'Philosophie', 'La justice et le droit', 5),
    ('BAC', 'Philosophie', 'La vérité et la science', 6),
    ('BAC', 'Philosophie', 'L''art et le beau', 7),
    ('BAC', 'Philosophie', 'La religion et la foi', 8),
    -- BAC — Histoire-Géographie
    ('BAC', 'Histoire-Géographie', 'Le monde de 1945 à nos jours', 1),
    ('BAC', 'Histoire-Géographie', 'La décolonisation et le tiers-monde', 2),
    ('BAC', 'Histoire-Géographie', 'Histoire contemporaine du Burkina Faso', 3),
    ('BAC', 'Histoire-Géographie', 'Géographie du développement et mondialisation', 4),
    ('BAC', 'Histoire-Géographie', 'Géographie du Burkina Faso', 5),
    ('BAC', 'Histoire-Géographie', 'Grands enjeux internationaux', 6),
    -- BAC — Anglais
    ('BAC', 'Anglais', 'Grammaire avancée', 1),
    ('BAC', 'Anglais', 'Compréhension de texte', 2),
    ('BAC', 'Anglais', 'Expression écrite (essai)', 3),
    ('BAC', 'Anglais', 'Traduction (thème et version)', 4),
    -- BAC — Physique-Chimie
    ('BAC', 'Physique-Chimie', 'Mécanique (cinématique et dynamique)', 1),
    ('BAC', 'Physique-Chimie', 'Électricité et circuits', 2),
    ('BAC', 'Physique-Chimie', 'Optique géométrique', 3),
    ('BAC', 'Physique-Chimie', 'Chimie des solutions (acides-bases)', 4),
    ('BAC', 'Physique-Chimie', 'Oxydoréduction', 5),
    ('BAC', 'Physique-Chimie', 'Thermodynamique', 6),
    ('BAC', 'Physique-Chimie', 'Physique nucléaire et radioactivité', 7),
    -- BAC — SVT
    ('BAC', 'SVT', 'Génétique et ADN', 1),
    ('BAC', 'SVT', 'Immunologie', 2),
    ('BAC', 'SVT', 'Reproduction et développement', 3),
    ('BAC', 'SVT', 'Physiologie nerveuse et hormonale', 4),
    ('BAC', 'SVT', 'Métabolisme cellulaire', 5),
    ('BAC', 'SVT', 'Géologie et tectonique des plaques', 6),
    ('BAC', 'SVT', 'Écologie et évolution', 7),
    -- BAC — Culture générale
    ('BAC', 'Culture générale', 'Actualité nationale et internationale', 1),
    ('BAC', 'Culture générale', 'Institutions et vie politique du Burkina Faso', 2),
    ('BAC', 'Culture générale', 'Enjeux de développement', 3),
    ('BAC', 'Culture générale', 'Grands défis mondiaux', 4)
) AS v(niveau_code, matiere_nom, nom, ordre)
JOIN matieres m ON m.nom = v.matiere_nom
JOIN niveaux n ON n.id = m.niveau_id AND n.code = v.niveau_code
ON CONFLICT (matiere_id, nom) DO NOTHING;
