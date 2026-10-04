-- =====================================================================
-- MIGRATION : SECTIONS DE CONCOURS + PSYCHOTECHNIQUE + SOUS-THÈMES
-- Modélise la composition d'un concours (épreuves + nombre de questions)
-- et sème les concours burkinabè de niveau Bac. Total type : 50 questions.
-- =====================================================================

-- Matière manquante : Psychotechnique (niveau BAC).
INSERT INTO matieres (niveau_id, nom, ordre)
SELECT id, 'Psychotechnique', 9 FROM niveaux WHERE code = 'BAC'
ON CONFLICT (niveau_id, nom) DO NOTHING;

-- Sous-thèmes Culture générale (BAC).
INSERT INTO sous_themes (matiere_id, nom, ordre)
SELECT m.id, st.nom, st.ordre
FROM matieres m, (VALUES
    ('Institutions du Burkina', 1),
    ('Histoire et géographie du Burkina', 2),
    ('Actualité nationale et internationale', 3),
    ('Sport et culture', 4)
) AS st(nom, ordre)
WHERE m.nom = 'Culture générale' AND m.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC')
ON CONFLICT (matiere_id, nom) DO NOTHING;

-- Sous-thèmes Psychotechnique (BAC).
INSERT INTO sous_themes (matiere_id, nom, ordre)
SELECT m.id, st.nom, st.ordre
FROM matieres m, (VALUES
    ('Suites logiques', 1),
    ('Séries numériques', 2),
    ('Aptitude verbale', 3),
    ('Attention et concentration', 4)
) AS st(nom, ordre)
WHERE m.nom = 'Psychotechnique' AND m.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC')
ON CONFLICT (matiere_id, nom) DO NOTHING;

-- Composition d'un concours : sections (épreuves) + nombre de questions.
CREATE TABLE IF NOT EXISTS sections_concours (
    id               SERIAL PRIMARY KEY,
    concours_id      INTEGER NOT NULL REFERENCES concours(id) ON DELETE CASCADE,
    nom              VARCHAR(150) NOT NULL,
    matiere_id       INTEGER REFERENCES matieres(id) ON DELETE SET NULL,
    nombre_questions SMALLINT NOT NULL DEFAULT 10,
    ordre            SMALLINT NOT NULL DEFAULT 0,
    UNIQUE (concours_id, nom)
);

CREATE INDEX IF NOT EXISTS idx_sections_concours_concours ON sections_concours(concours_id);

-- Concours burkinabè de niveau Bac (idempotent).
INSERT INTO concours (nom, organisme, niveau_id, description, actif)
SELECT v.nom, v.organisme, n.id, v.description, TRUE
FROM (VALUES
    ('Fonction publique — catégorie B', 'Ministère de la Fonction publique', 'Concours direct niveau Bac pour la fonction publique.'),
    ('ENAM — cycle A', 'ENAM', 'École Nationale d''Administration et de Magistrature.'),
    ('ENSP — concours d''entrée', 'ENSP', 'École Nationale de Santé Publique.'),
    ('Police nationale', 'Police nationale', 'Recrutement des élèves officiers et agents de police.'),
    ('Gendarmerie nationale', 'Gendarmerie nationale', 'Recrutement des élèves sous-officiers de gendarmerie.'),
    ('Eaux et Forêts', 'Ministère de l''Environnement', 'Recrutement des agents des eaux et forêts.'),
    ('Douanes', 'Direction générale des douanes', 'Recrutement des agents de la douane.')
) AS v(nom, organisme, description)
JOIN niveaux n ON n.code = 'BAC'
WHERE NOT EXISTS (SELECT 1 FROM concours c WHERE c.nom = v.nom);

-- Composition type (50 questions) appliquée aux concours BAC semés.
INSERT INTO sections_concours (concours_id, nom, matiere_id, nombre_questions, ordre)
SELECT c.id, s.nom, m.id, s.nb, s.ordre
FROM concours c
CROSS JOIN (VALUES
    ('Culture générale', 'Culture générale', 10, 1),
    ('Mathématiques', 'Mathématiques', 8, 2),
    ('Physique-Chimie', 'Physique-Chimie', 6, 3),
    ('SVT', 'SVT', 6, 4),
    ('Français (Littérature)', 'Français', 6, 5),
    ('Philosophie', 'Philosophie', 4, 6),
    ('Psychotechnique', 'Psychotechnique', 10, 7)
) AS s(nom, matiere_nom, nb, ordre)
LEFT JOIN matieres m ON m.nom = s.matiere_nom AND m.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC')
WHERE c.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC')
  AND NOT EXISTS (SELECT 1 FROM sections_concours sc WHERE sc.concours_id = c.id AND sc.nom = s.nom);
