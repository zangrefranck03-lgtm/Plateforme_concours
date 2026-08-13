-- =====================================================================
-- MIGRATION : BADGES + OBJECTIF CONCOURS
-- Idempotent : peut être relancé sans casser une base déjà migrée.
-- =====================================================================

CREATE TABLE IF NOT EXISTS badges (
    id          SMALLSERIAL PRIMARY KEY,
    code        VARCHAR(50) NOT NULL UNIQUE,
    nom         VARCHAR(150) NOT NULL,
    description VARCHAR(255),
    icone       VARCHAR(10)
);

CREATE TABLE IF NOT EXISTS utilisateur_badges (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id  UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    badge_id        SMALLINT NOT NULL REFERENCES badges(id) ON DELETE CASCADE,
    -- NULL pour les badges génériques ; renseigné pour "Expert en X"
    -- (un candidat peut obtenir ce badge une fois par matière).
    matiere_id      INTEGER REFERENCES matieres(id) ON DELETE CASCADE,
    date_obtention  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- NULL n'est jamais égal à NULL dans une contrainte UNIQUE classique,
-- d'où deux index partiels pour empêcher les doublons dans les deux cas.
CREATE UNIQUE INDEX IF NOT EXISTS uq_utilisateur_badge_sans_matiere
    ON utilisateur_badges (utilisateur_id, badge_id) WHERE matiere_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_utilisateur_badge_avec_matiere
    ON utilisateur_badges (utilisateur_id, badge_id, matiere_id) WHERE matiere_id IS NOT NULL;

INSERT INTO badges (code, nom, description, icone) VALUES
    ('premier_pas', 'Premier pas', 'Réussir sa première question', '🏅'),
    ('cent_questions', '100 questions réussies', 'Cumuler 100 bonnes réponses', '🏅'),
    ('cinq_cent_questions', '500 questions réussies', 'Cumuler 500 bonnes réponses', '🏅'),
    ('serie_7', 'Série de 7 jours', '7 jours de révision consécutifs', '🔥'),
    ('serie_30', 'Série de 30 jours', '30 jours de révision consécutifs', '🔥'),
    ('expert_matiere', 'Expert', '≥90% de réussite sur une matière (min. 20 questions)', '⭐'),
    ('premier_examen', 'Premier examen blanc', 'Terminer son premier examen blanc', '📝'),
    ('sans_faute', 'Sans-faute', 'Obtenir la note maximale à un examen blanc', '🏆')
ON CONFLICT (code) DO NOTHING;


CREATE TABLE IF NOT EXISTS objectif_utilisateur (
    utilisateur_id  UUID PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
    niveau_id       SMALLINT NOT NULL REFERENCES niveaux(id),
    date_examen     DATE,
    date_maj        TIMESTAMPTZ NOT NULL DEFAULT now()
);
