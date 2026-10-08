-- =====================================================================
-- PLATEFORME DE PRÉPARATION AUX CONCOURS — SCHÉMA DE BASE DE DONNÉES
-- Étape 1 : Fondations (niveaux, matières, sous-thèmes, types de questions)
-- PostgreSQL 15+
-- =====================================================================

-- Extensions utiles (UUID, recherche texte)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";   -- pour gen_random_uuid()

-- ---------------------------------------------------------------------
-- TYPES ÉNUMÉRÉS
-- ---------------------------------------------------------------------

CREATE TYPE role_utilisateur AS ENUM ('admin', 'candidat');

CREATE TYPE difficulte_question AS ENUM ('facile', 'moyen', 'difficile');

CREATE TYPE origine_question AS ENUM ('import_ia', 'generation_ia', 'manuel');

CREATE TYPE statut_question AS ENUM ('en_attente', 'validee', 'modifiee', 'rejetee');

CREATE TYPE type_source AS ENUM ('bibliotheque_fondateur', 'cours_complementaire');

CREATE TYPE statut_traitement_source AS ENUM ('a_traiter', 'en_cours', 'traite', 'echec');

CREATE TYPE formule_abonnement AS ENUM ('mensuel', 'trimestriel', 'annuel');

CREATE TYPE statut_abonnement AS ENUM ('actif', 'expire', 'annule');

CREATE TYPE moyen_paiement AS ENUM ('orange_money', 'moov_money', 'wave_money', 'telecel_money', 'coris_money', 'carte_bancaire');

CREATE TYPE statut_paiement AS ENUM ('en_attente', 'reussi', 'echoue', 'rembourse');

CREATE TYPE statut_examen AS ENUM ('en_cours', 'termine', 'abandonne');

CREATE TYPE type_reponse_question AS ENUM ('unique', 'multiple', 'vrai_faux', 'numerique');

CREATE TYPE type_traitement_ia AS ENUM ('import', 'classification', 'generation', 'extraction_explication', 'detection_doublon');


-- ---------------------------------------------------------------------
-- UTILISATEURS
-- ---------------------------------------------------------------------

CREATE TABLE utilisateurs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nom_complet         VARCHAR(150) NOT NULL,
    email               VARCHAR(255) NOT NULL UNIQUE,
    mot_de_passe_hash   VARCHAR(255) NOT NULL,
    role                role_utilisateur NOT NULL DEFAULT 'candidat',
    telephone           VARCHAR(20),
    actif               BOOLEAN NOT NULL DEFAULT TRUE,
    echecs_connexion    INTEGER NOT NULL DEFAULT 0,   -- anti brute-force
    verrouille_jusqua   TIMESTAMPTZ,                  -- verrouillage temporaire du compte
    email_verifie       BOOLEAN NOT NULL DEFAULT FALSE,
    code_verification   VARCHAR(100),                 -- hash du code de vérification email
    code_expire_le      TIMESTAMPTZ,
    date_creation       TIMESTAMPTZ NOT NULL DEFAULT now(),
    derniere_connexion  TIMESTAMPTZ
);

CREATE INDEX idx_utilisateurs_email ON utilisateurs(email);
CREATE INDEX idx_utilisateurs_role ON utilisateurs(role);

-- Sessions actives : une par appareil connecté. Le jti est embarqué dans le
-- JWT et vérifié à chaque requête, ce qui permet de révoquer une session
-- (déconnexion) et de limiter le nombre d'appareils simultanés par compte.
CREATE TABLE sessions (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id    UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    jti               VARCHAR(64) NOT NULL UNIQUE,
    appareil          VARCHAR(255),
    cree_le           TIMESTAMPTZ NOT NULL DEFAULT now(),
    actif             BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_sessions_utilisateur ON sessions(utilisateur_id) WHERE actif;


-- ---------------------------------------------------------------------
-- ORGANISATION DES CONTENUS : NIVEAUX / MATIÈRES / SOUS-THÈMES / TYPES
-- ---------------------------------------------------------------------

CREATE TABLE niveaux (
    id      SMALLSERIAL PRIMARY KEY,
    code    VARCHAR(20) NOT NULL UNIQUE,   -- 'BEPC', 'BAC', 'LICENCE'
    nom     VARCHAR(100) NOT NULL,
    ordre   SMALLINT NOT NULL DEFAULT 0    -- pour l'affichage
);

CREATE TABLE matieres (
    id          SERIAL PRIMARY KEY,
    niveau_id   SMALLINT NOT NULL REFERENCES niveaux(id) ON DELETE CASCADE,
    nom         VARCHAR(100) NOT NULL,
    ordre       SMALLINT NOT NULL DEFAULT 0,
    UNIQUE (niveau_id, nom)
);

CREATE INDEX idx_matieres_niveau ON matieres(niveau_id);

CREATE TABLE sous_themes (
    id          SERIAL PRIMARY KEY,
    matiere_id  INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
    nom         VARCHAR(150) NOT NULL,
    ordre       SMALLINT NOT NULL DEFAULT 0,
    UNIQUE (matiere_id, nom)
);

CREATE INDEX idx_sous_themes_matiere ON sous_themes(matiere_id);

CREATE TABLE types_question (
    id      SMALLSERIAL PRIMARY KEY,
    code    VARCHAR(30) NOT NULL UNIQUE,   -- 'qcm', 'suite_logique', 'vocabulaire', 'calcul', 'dissertation_courte'
    nom     VARCHAR(100) NOT NULL
);


-- ---------------------------------------------------------------------
-- CONCOURS (préparation ciblée, distincte de la banque scolaire générale)
-- ---------------------------------------------------------------------

CREATE TABLE concours (
    id              SERIAL PRIMARY KEY,
    nom             VARCHAR(150) NOT NULL,
    organisme       VARCHAR(150),
    niveau_id       SMALLINT REFERENCES niveaux(id),
    description     TEXT,
    actif           BOOLEAN NOT NULL DEFAULT TRUE,
    date_creation   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_concours_niveau ON concours(niveau_id);

CREATE TABLE sessions_concours (
    id              SERIAL PRIMARY KEY,
    concours_id     INTEGER NOT NULL REFERENCES concours(id) ON DELETE CASCADE,
    annee           SMALLINT NOT NULL,
    date_session    DATE,
    UNIQUE (concours_id, annee)
);

CREATE TABLE sections_concours (
    id               SERIAL PRIMARY KEY,
    concours_id      INTEGER NOT NULL REFERENCES concours(id) ON DELETE CASCADE,
    nom              VARCHAR(150) NOT NULL,
    matiere_id       INTEGER REFERENCES matieres(id) ON DELETE SET NULL,
    nombre_questions SMALLINT NOT NULL DEFAULT 10,
    ordre            SMALLINT NOT NULL DEFAULT 0,
    UNIQUE (concours_id, nom)
);

CREATE INDEX idx_sections_concours_concours ON sections_concours(concours_id);


-- ---------------------------------------------------------------------
-- SOURCES (documents importés par les fondateurs)
-- ---------------------------------------------------------------------

CREATE TABLE sources (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type                type_source NOT NULL,
    nom_fichier         VARCHAR(255) NOT NULL,
    chemin_stockage     TEXT,                        -- URL/chemin du fichier original
    fondateur_id        UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
    matiere_id          INTEGER REFERENCES matieres(id) ON DELETE SET NULL,
    sous_theme_cible_id INTEGER REFERENCES sous_themes(id) ON DELETE SET NULL,  -- pour génération ciblée
    cibles_extraction  TEXT,                        -- ex. "questions 1 à 50"
    pages_cibles       VARCHAR(60),                 -- ex. "1-5, 8"
    statut_traitement   statut_traitement_source NOT NULL DEFAULT 'a_traiter',
    nb_questions_extraites INTEGER NOT NULL DEFAULT 0,
    pages_total         INTEGER,
    pages_traitees      INTEGER NOT NULL DEFAULT 0,
    progression_pct     NUMERIC(5,2) NOT NULL DEFAULT 0,
    estimation_secondes INTEGER,
    etape_traitement    VARCHAR(40),
    message_traitement  TEXT,
    traitement_demarre_le TIMESTAMPTZ,
    traitement_maj_le   TIMESTAMPTZ,
    date_import         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_sources_statut ON sources(statut_traitement);


-- ---------------------------------------------------------------------
-- BANQUE DE QUESTIONS
-- ---------------------------------------------------------------------

CREATE TABLE questions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    niveau_id           SMALLINT NOT NULL REFERENCES niveaux(id),
    matiere_id          INTEGER NOT NULL REFERENCES matieres(id),
    sous_theme_id       INTEGER REFERENCES sous_themes(id),
    type_question_id    SMALLINT NOT NULL REFERENCES types_question(id),
    difficulte          difficulte_question NOT NULL DEFAULT 'moyen',

    -- Rattachement optionnel à un concours précis (préparation ciblée)
    concours_id          INTEGER REFERENCES concours(id) ON DELETE SET NULL,
    session_concours_id  INTEGER REFERENCES sessions_concours(id) ON DELETE SET NULL,

    enonce              TEXT NOT NULL,
    choix               JSONB,              -- ex: {"A": "...", "B": "...", "C": "...", "D": "..."} pour un QCM
    type_reponse        type_reponse_question NOT NULL DEFAULT 'unique',
    reponse_correcte    TEXT NOT NULL,       -- réponse unique, ou liste séparée par virgules si type_reponse='multiple'
    explication         TEXT,

    origine             origine_question NOT NULL DEFAULT 'manuel',
    source_id           UUID REFERENCES sources(id) ON DELETE SET NULL,
    page_source         VARCHAR(50),        -- ex: "p.12", pour retrouver le passage exact du document original
    score_confiance      NUMERIC(3,2),       -- confiance IA entre 0 et 1, si applicable

    statut              statut_question NOT NULL DEFAULT 'en_attente',
    valide_par           UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
    date_validation      TIMESTAMPTZ,

    date_creation        TIMESTAMPTZ NOT NULL DEFAULT now(),
    date_maj             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_questions_filtre ON questions(niveau_id, matiere_id, sous_theme_id);
CREATE INDEX idx_questions_statut ON questions(statut);
CREATE INDEX idx_questions_origine ON questions(origine);
CREATE INDEX idx_questions_concours ON questions(concours_id, session_concours_id);

-- File de validation admin : vue pratique
CREATE VIEW file_validation AS
SELECT q.id, q.enonce, q.origine, q.score_confiance, q.date_creation,
       m.nom AS matiere, st.nom AS sous_theme, n.code AS niveau
FROM questions q
JOIN matieres m ON m.id = q.matiere_id
JOIN niveaux n ON n.id = q.niveau_id
LEFT JOIN sous_themes st ON st.id = q.sous_theme_id
WHERE q.statut = 'en_attente'
ORDER BY q.date_creation ASC;


-- ---------------------------------------------------------------------
-- TRAÇABILITÉ DES TRAITEMENTS IA (import, classification, génération...)
-- ---------------------------------------------------------------------
-- Une ligne par appel IA : permet de savoir quel modèle / prompt a produit
-- ou modifié quelle question, utile pour le debug et l'arbitrage des coûts
-- entre fournisseurs (section 19 de la feuille de route).

CREATE TABLE traitements_ia (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id           UUID REFERENCES sources(id) ON DELETE SET NULL,
    question_id         UUID REFERENCES questions(id) ON DELETE SET NULL,
    type_traitement     type_traitement_ia NOT NULL,
    modele              VARCHAR(100) NOT NULL,      -- ex: 'claude-haiku-4-5', 'gpt-4o-mini'
    prompt_version       VARCHAR(50),
    resultat            JSONB,                       -- sortie brute du modèle, pour audit
    score_confiance      NUMERIC(3,2),
    statut               VARCHAR(30) NOT NULL DEFAULT 'termine',
    date_traitement       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_traitements_ia_source ON traitements_ia(source_id);
CREATE INDEX idx_traitements_ia_question ON traitements_ia(question_id);


-- ---------------------------------------------------------------------
-- ABONNEMENTS ET PAIEMENTS
-- ---------------------------------------------------------------------

CREATE TABLE abonnements (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id  UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    formule         formule_abonnement NOT NULL,
    montant         NUMERIC(10,2) NOT NULL,
    date_debut      DATE NOT NULL,
    date_fin        DATE NOT NULL,
    statut          statut_abonnement NOT NULL DEFAULT 'actif',
    date_creation   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_abonnements_utilisateur ON abonnements(utilisateur_id);
CREATE INDEX idx_abonnements_statut ON abonnements(statut);

CREATE TABLE paiements (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    abonnement_id           UUID NOT NULL REFERENCES abonnements(id) ON DELETE CASCADE,
    montant                 NUMERIC(10,2) NOT NULL,
    moyen_paiement          moyen_paiement NOT NULL,
    telephone_paiement      VARCHAR(20),
    reference_transaction   VARCHAR(100),
    statut                  statut_paiement NOT NULL DEFAULT 'en_attente',
    date_paiement           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_paiements_abonnement ON paiements(abonnement_id);


-- ---------------------------------------------------------------------
-- EXAMENS BLANCS
-- ---------------------------------------------------------------------

CREATE TABLE examens_blancs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id  UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    niveau_id       SMALLINT NOT NULL REFERENCES niveaux(id),
    matiere_id      INTEGER REFERENCES matieres(id),   -- NULL = toutes matières du niveau
    duree_secondes  INTEGER NOT NULL,
    note            NUMERIC(5,2),
    bareme          NUMERIC(5,2) NOT NULL DEFAULT 20,   -- tous les examens ne sont pas notés sur 20
    nb_bonnes_reponses     INTEGER,
    nb_mauvaises_reponses  INTEGER,
    nb_non_reponses        INTEGER,
    statut          statut_examen NOT NULL DEFAULT 'en_cours',
    date_debut      TIMESTAMPTZ NOT NULL DEFAULT now(),
    date_fin        TIMESTAMPTZ
);

CREATE INDEX idx_examens_utilisateur ON examens_blancs(utilisateur_id);

CREATE TABLE examen_questions (
    examen_id           UUID NOT NULL REFERENCES examens_blancs(id) ON DELETE CASCADE,
    question_id         UUID NOT NULL REFERENCES questions(id),
    ordre               SMALLINT NOT NULL,
    reponse_utilisateur TEXT,
    est_correcte        BOOLEAN,
    temps_reponse_secondes INTEGER,
    PRIMARY KEY (examen_id, question_id)
);


-- ---------------------------------------------------------------------
-- RÉPÉTITION ESPACÉE ET PROGRESSION (100% algorithmique, sans IA)
-- ---------------------------------------------------------------------
-- tentatives_questions = source de vérité brute (historique complet,
-- chaque réponse d'un utilisateur à une question, en ou hors examen).
-- progression_utilisateur = table de synthèse, recalculée automatiquement
-- par trigger à chaque insertion dans tentatives_questions, pour garder
-- des lectures rapides côté application sans risque de désynchronisation.

CREATE TABLE tentatives_questions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id          UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    question_id             UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    examen_id               UUID REFERENCES examens_blancs(id) ON DELETE SET NULL,  -- NULL = révision libre
    reponse_donnee          TEXT,
    est_correcte            BOOLEAN NOT NULL,
    temps_reponse_secondes  INTEGER,
    date_tentative          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tentatives_utilisateur_question ON tentatives_questions(utilisateur_id, question_id);
CREATE INDEX idx_tentatives_examen ON tentatives_questions(examen_id);

CREATE TABLE progression_utilisateur (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    utilisateur_id          UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
    question_id             UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    nb_vues                 INTEGER NOT NULL DEFAULT 0,
    nb_reussites            INTEGER NOT NULL DEFAULT 0,
    nb_echecs               INTEGER NOT NULL DEFAULT 0,
    derniere_reponse_correcte BOOLEAN,
    intervalle_jours        SMALLINT NOT NULL DEFAULT 1,   -- 1, 3, 7, 14, 30...
    prochaine_revision_date DATE,
    date_derniere_revision  TIMESTAMPTZ,
    UNIQUE (utilisateur_id, question_id)
);

CREATE INDEX idx_progression_utilisateur ON progression_utilisateur(utilisateur_id, prochaine_revision_date);

-- Séquence de répétition espacée : 1 -> 3 -> 7 -> 14 -> 30 -> 30 (palier)
-- En cas d'échec, l'intervalle est réinitialisé à 1 jour.
CREATE OR REPLACE FUNCTION fn_prochain_intervalle(intervalle_actuel INTEGER, correcte BOOLEAN)
RETURNS INTEGER AS $$
BEGIN
    IF NOT correcte THEN
        RETURN 1;
    END IF;
    RETURN CASE intervalle_actuel
        WHEN 1  THEN 3
        WHEN 3  THEN 7
        WHEN 7  THEN 14
        WHEN 14 THEN 30
        ELSE 30
    END;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION trg_maj_progression() RETURNS TRIGGER AS $$
DECLARE
    v_intervalle SMALLINT;
BEGIN
    INSERT INTO progression_utilisateur (utilisateur_id, question_id, nb_vues, nb_reussites, nb_echecs,
                                          derniere_reponse_correcte, intervalle_jours,
                                          prochaine_revision_date, date_derniere_revision)
    VALUES (NEW.utilisateur_id, NEW.question_id, 1,
            CASE WHEN NEW.est_correcte THEN 1 ELSE 0 END,
            CASE WHEN NEW.est_correcte THEN 0 ELSE 1 END,
            NEW.est_correcte, fn_prochain_intervalle(1, NEW.est_correcte),
            (CURRENT_DATE + fn_prochain_intervalle(1, NEW.est_correcte) * INTERVAL '1 day'),
            NEW.date_tentative)
    ON CONFLICT (utilisateur_id, question_id) DO UPDATE
    SET nb_vues = progression_utilisateur.nb_vues + 1,
        nb_reussites = progression_utilisateur.nb_reussites + CASE WHEN NEW.est_correcte THEN 1 ELSE 0 END,
        nb_echecs = progression_utilisateur.nb_echecs + CASE WHEN NEW.est_correcte THEN 0 ELSE 1 END,
        derniere_reponse_correcte = NEW.est_correcte,
        intervalle_jours = fn_prochain_intervalle(progression_utilisateur.intervalle_jours, NEW.est_correcte),
        prochaine_revision_date = CURRENT_DATE + fn_prochain_intervalle(progression_utilisateur.intervalle_jours, NEW.est_correcte) * INTERVAL '1 day',
        date_derniere_revision = NEW.date_tentative;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_tentatives_maj_progression
AFTER INSERT ON tentatives_questions
FOR EACH ROW EXECUTE FUNCTION trg_maj_progression();


-- ---------------------------------------------------------------------
-- GAMIFICATION (XP + séries quotidiennes)
-- ---------------------------------------------------------------------
-- XP : +10 par bonne réponse. Série : +1 si dernière activité = hier,
-- remise à 1 en cas d'absence, inchangée si déjà compté aujourd'hui.

CREATE TABLE gamification_utilisateur (
    utilisateur_id           UUID PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
    xp_total                 INTEGER NOT NULL DEFAULT 0,
    serie_jours_consecutifs  INTEGER NOT NULL DEFAULT 0,
    date_derniere_activite   DATE,
    date_maj                 TIMESTAMPTZ NOT NULL DEFAULT now()
);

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

CREATE TRIGGER trg_tentatives_maj_gamification
AFTER INSERT ON tentatives_questions
FOR EACH ROW EXECUTE FUNCTION fn_maj_gamification();


-- ---------------------------------------------------------------------
-- BADGES
-- ---------------------------------------------------------------------

CREATE TABLE badges (
    id          SMALLSERIAL PRIMARY KEY,
    code        VARCHAR(50) NOT NULL UNIQUE,
    nom         VARCHAR(150) NOT NULL,
    description VARCHAR(255),
    icone       VARCHAR(10)
);

CREATE TABLE utilisateur_badges (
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
CREATE UNIQUE INDEX uq_utilisateur_badge_sans_matiere
    ON utilisateur_badges (utilisateur_id, badge_id) WHERE matiere_id IS NULL;
CREATE UNIQUE INDEX uq_utilisateur_badge_avec_matiere
    ON utilisateur_badges (utilisateur_id, badge_id, matiere_id) WHERE matiere_id IS NOT NULL;


-- ---------------------------------------------------------------------
-- OBJECTIF CONCOURS
-- ---------------------------------------------------------------------

CREATE TABLE objectif_utilisateur (
    utilisateur_id  UUID PRIMARY KEY REFERENCES utilisateurs(id) ON DELETE CASCADE,
    niveau_id       SMALLINT NOT NULL REFERENCES niveaux(id),
    date_examen     DATE,
    date_maj        TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ---------------------------------------------------------------------
-- DONNÉES DE RÉFÉRENCE INITIALES
-- ---------------------------------------------------------------------

INSERT INTO niveaux (code, nom, ordre) VALUES
    ('BEPC', 'BEPC', 1),
    ('BAC', 'Baccalauréat', 2),
    ('LICENCE', 'Licence', 3);

INSERT INTO types_question (code, nom) VALUES
    ('qcm', 'QCM'),
    ('suite_logique', 'Suite logique'),
    ('vocabulaire', 'Vocabulaire'),
    ('calcul', 'Calcul'),
    ('dissertation_courte', 'Dissertation courte');

-- Exemple de matières BEPC (à compléter/adapter selon la bibliothèque réelle)
INSERT INTO matieres (niveau_id, nom, ordre)
SELECT id, m.nom, m.ordre
FROM niveaux, (VALUES
    ('Français', 1), ('Mathématiques', 2), ('Histoire-Géographie', 3),
    ('SVT', 4), ('Culture générale', 5), ('Anglais', 6)
) AS m(nom, ordre)
WHERE niveaux.code = 'BEPC';

-- Matières de départ pour le BAC (assez standardisées) — rien pour la
-- Licence, qui varie trop selon la filière : à ajouter depuis l'écran
-- admin "Matières" au cas par cas.
INSERT INTO matieres (niveau_id, nom, ordre)
SELECT id, m.nom, m.ordre
FROM niveaux, (VALUES
    ('Français', 1), ('Mathématiques', 2), ('Philosophie', 3),
    ('Histoire-Géographie', 4), ('Anglais', 5), ('Physique-Chimie', 6),
    ('SVT', 7), ('Culture générale', 8), ('Psychotechnique', 9)
) AS m(nom, ordre)
WHERE niveaux.code = 'BAC';

INSERT INTO badges (code, nom, description, icone) VALUES
    ('premier_pas', 'Premier pas', 'Réussir sa première question', '🏅'),
    ('cent_questions', '100 questions réussies', 'Cumuler 100 bonnes réponses', '🏅'),
    ('cinq_cent_questions', '500 questions réussies', 'Cumuler 500 bonnes réponses', '🏅'),
    ('serie_7', 'Série de 7 jours', '7 jours de révision consécutifs', '🔥'),
    ('serie_30', 'Série de 30 jours', '30 jours de révision consécutifs', '🔥'),
    ('expert_matiere', 'Expert', '≥90% de réussite sur une matière (min. 20 questions)', '⭐'),
    ('premier_examen', 'Premier examen blanc', 'Terminer son premier examen blanc', '📝'),
    ('sans_faute', 'Sans-faute', 'Obtenir la note maximale à un examen blanc', '🏆');

-- Sous-thèmes Culture générale (BAC).
INSERT INTO sous_themes (matiere_id, nom, ordre)
SELECT m.id, st.nom, st.ordre
FROM matieres m, (VALUES
    ('Institutions du Burkina', 1),
    ('Histoire et géographie du Burkina', 2),
    ('Actualité nationale et internationale', 3),
    ('Sport et culture', 4)
) AS st(nom, ordre)
WHERE m.nom = 'Culture générale' AND m.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC');

-- Sous-thèmes Psychotechnique (BAC).
INSERT INTO sous_themes (matiere_id, nom, ordre)
SELECT m.id, st.nom, st.ordre
FROM matieres m, (VALUES
    ('Suites logiques', 1),
    ('Séries numériques', 2),
    ('Aptitude verbale', 3),
    ('Attention et concentration', 4)
) AS st(nom, ordre)
WHERE m.nom = 'Psychotechnique' AND m.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC');

-- Concours burkinabè de niveau Bac.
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
JOIN niveaux n ON n.code = 'BAC';

-- Composition type (50 questions) appliquée aux concours BAC.
INSERT INTO sections_concours (concours_id, nom, matiere_id, nombre_questions, ordre)
SELECT c.id, s.nom, m.id, s.nb, s.ordre
FROM concours c
CROSS JOIN (VALUES
    ('Culture générale', 'Culture générale', 10, 1),
    ('Mathématiques', 'Mathématiques', 8, 2),
    ('Physique-Chimie', 'Physique-Chimie', 6, 3),
    ('SVT', 'SVT', 6, 4),
    ('Français', 'Français', 6, 5),
    ('Philosophie', 'Philosophie', 4, 6),
    ('Psychotechnique', 'Psychotechnique', 10, 7)
) AS s(nom, matiere_nom, nb, ordre)
LEFT JOIN matieres m ON m.nom = s.matiere_nom AND m.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC')
WHERE c.niveau_id = (SELECT id FROM niveaux WHERE code = 'BAC');
