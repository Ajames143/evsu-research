-- ============================================================
-- Migration 042: Reviewer assignment & scored evaluation instrument
-- ============================================================
-- Implements docs/review-rubric-spec.md §1. Until now a hearing produced a
-- verdict (`reviews.decision`) plus free text, with no record of who was
-- assigned to review, what they scored, or how the panel reached its result.
-- The system could not reproduce or defend a decision.
--
-- The split this introduces: an *individual scored review* by an assigned
-- reviewer, and a *panel decision* by the chair. Only the latter moves a
-- proposal's stage, so constants/workflow.js is untouched — scoring is a
-- layer that feeds the chair's decision, not a new part of the state machine.
--
-- Written idempotently (IF NOT EXISTS / INSERT IGNORE) because MySQL DDL is
-- not transactional and a part-applied run must be repeatable.
-- ============================================================

-- ── The versioned instrument ────────────────────────────────────────────
-- Rubrics are versioned and never edited in place once scored against:
-- rewriting an active rubric would silently rewrite the meaning of every
-- score already recorded. The API forks a new version instead.
CREATE TABLE IF NOT EXISTS review_rubrics (
  id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name             VARCHAR(150) NOT NULL,
  submission_type  VARCHAR(20)  NOT NULL,
  version          INT UNSIGNED NOT NULL DEFAULT 1,
  is_active        TINYINT(1)   NOT NULL DEFAULT 0,
  created_by       INT UNSIGNED NULL,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rubric_version (submission_type, version),
  KEY idx_rubric_active (submission_type, is_active),
  CONSTRAINT fk_rubric_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_rubric_type CHECK (submission_type IN ('proposal', 'complete_paper'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── The rows of one rubric ──────────────────────────────────────────────
-- Weights are percentages that must sum to 100. That is validated in the
-- route rather than here: MySQL cannot express a cross-row CHECK, and a
-- half-built draft rubric has to be allowed to exist.
CREATE TABLE IF NOT EXISTS review_criteria (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  rubric_id   INT UNSIGNED NOT NULL,
  sort_order  INT UNSIGNED NOT NULL DEFAULT 0,
  label       VARCHAR(150) NOT NULL,
  description VARCHAR(500) NULL,
  weight      DECIMAL(5,2) NOT NULL,
  max_score   INT UNSIGNED NOT NULL DEFAULT 5,
  PRIMARY KEY (id),
  KEY idx_criteria_rubric (rubric_id, sort_order),
  CONSTRAINT fk_criteria_rubric FOREIGN KEY (rubric_id) REFERENCES review_rubrics (id) ON DELETE CASCADE,
  CONSTRAINT chk_criteria_weight CHECK (weight > 0),
  CONSTRAINT chk_criteria_max CHECK (max_score BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Panel membership ────────────────────────────────────────────────────
-- `round` exists because the revision loop returns a proposal to the *same*
-- review stage. Without it, a re-review after revision would collide with the
-- first-round row on the unique key.
CREATE TABLE IF NOT EXISTS review_assignments (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  proposal_id   INT UNSIGNED NOT NULL,
  reviewer_id   INT UNSIGNED NOT NULL,
  stage         VARCHAR(30)  NOT NULL,
  round         INT UNSIGNED NOT NULL DEFAULT 1,
  status        VARCHAR(20)  NOT NULL DEFAULT 'pending',
  coi_declared  TINYINT(1)   NOT NULL DEFAULT 0,
  coi_remarks   VARCHAR(500) NULL,
  due_date      DATE NULL,
  assigned_by   INT UNSIGNED NULL,
  assigned_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at  TIMESTAMP NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_assignment (proposal_id, reviewer_id, stage, round),
  KEY idx_assignment_reviewer (reviewer_id, status),
  KEY idx_assignment_due (status, due_date),
  CONSTRAINT fk_assignment_proposal FOREIGN KEY (proposal_id) REFERENCES research_proposals (id) ON DELETE CASCADE,
  CONSTRAINT fk_assignment_reviewer FOREIGN KEY (reviewer_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_assignment_assigner FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_assignment_status CHECK (status IN ('pending', 'declined', 'submitted')),
  CONSTRAINT chk_assignment_stage CHECK (stage IN ('research_hearing', 'in_house_review'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── One reviewer's score on one criterion ───────────────────────────────
CREATE TABLE IF NOT EXISTS review_scores (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  review_id    INT UNSIGNED NOT NULL,
  criterion_id INT UNSIGNED NOT NULL,
  score        DECIMAL(5,2) NOT NULL,
  remarks      VARCHAR(500) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_score (review_id, criterion_id),
  KEY idx_score_criterion (criterion_id),
  CONSTRAINT fk_score_review FOREIGN KEY (review_id) REFERENCES reviews (id) ON DELETE CASCADE,
  CONSTRAINT fk_score_criterion FOREIGN KEY (criterion_id) REFERENCES review_criteria (id) ON DELETE CASCADE,
  CONSTRAINT chk_score_range CHECK (score >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Widen `reviews` to carry a scored review ────────────────────────────
-- Existing rows are legacy chair decisions: assignment_id NULL, round 1, and
-- is_panel_decision 1 via the column default backfilling every current row.
-- `decision`, `stage` and `comments` are untouched, so reports.js and the
-- dashboard keep working unmodified.
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS assignment_id     INT UNSIGNED NULL AFTER reviewer_id,
  ADD COLUMN IF NOT EXISTS rubric_id         INT UNSIGNED NULL AFTER assignment_id,
  ADD COLUMN IF NOT EXISTS total_score       DECIMAL(6,2) NULL AFTER comments,
  ADD COLUMN IF NOT EXISTS recommendation    VARCHAR(20)  NULL AFTER total_score,
  ADD COLUMN IF NOT EXISTS round             INT UNSIGNED NOT NULL DEFAULT 1 AFTER recommendation,
  ADD COLUMN IF NOT EXISTS is_panel_decision TINYINT(1)   NOT NULL DEFAULT 1 AFTER round;

ALTER TABLE reviews
  ADD CONSTRAINT fk_reviews_assignment FOREIGN KEY (assignment_id) REFERENCES review_assignments (id) ON DELETE SET NULL;

ALTER TABLE reviews
  ADD CONSTRAINT fk_reviews_rubric FOREIGN KEY (rubric_id) REFERENCES review_rubrics (id) ON DELETE SET NULL;

-- ── Settings ────────────────────────────────────────────────────────────
INSERT IGNORE INTO system_settings (setting_key, setting_value, description) VALUES
  ('review_min_reviewers', '2',     'Minimum submitted reviews before a panel decision may be recorded'),
  ('review_blind',         'false', 'Hide proponent identity from assigned reviewers'),
  ('review_band_approve',  '80',    'Weighted score at or above which "approve" is suggested to the chair'),
  ('review_band_revise',   '60',    'Weighted score at or above which "revise" is suggested to the chair');

-- ── Seeded instruments ──────────────────────────────────────────────────
-- IMPORTANT: these criteria and weights are PLACEHOLDERS modeled on typical
-- CHED instruments, not EVSU's actual hearing form (spec §6 Q1 is still open).
-- They are therefore seeded as DRAFTS — is_active = 0. Nothing scores against
-- them until the RMEO reviews the criteria and activates a rubric from the
-- Settings panel. A submission type with no active rubric simply has no score
-- sheet; the chair's decision still works exactly as it does today.
INSERT IGNORE INTO review_rubrics (id, name, submission_type, version, is_active) VALUES
  (1, 'R&D Proposal Hearing Instrument (draft)', 'proposal',       1, 0),
  (2, 'In-House Review Instrument (draft)',      'complete_paper', 1, 0);

INSERT IGNORE INTO review_criteria (rubric_id, sort_order, label, description, weight, max_score) VALUES
  (1, 0, 'Relevance and significance',   'Fit with the institutional and national research agenda, and the significance of the problem addressed.', 20.00, 5),
  (1, 1, 'Objectives and research questions', 'Clarity, specificity and answerability of the stated objectives.',                                    15.00, 5),
  (1, 2, 'Methodology and research design',   'Soundness of the design, sampling, instruments and analysis plan.',                                   25.00, 5),
  (1, 3, 'Feasibility',                  'Realism of the timeline, the team''s capability, and the resources available.',                            15.00, 5),
  (1, 4, 'Budget reasonableness',        'Justification and proportionality of the requested budget.',                                               15.00, 5),
  (1, 5, 'Expected outputs and SDG alignment', 'Value of the stated outputs and their alignment with the declared SDG.',                             10.00, 5),

  (2, 0, 'Relevance and significance',   'Fit with the institutional and national research agenda, and the significance of the problem addressed.', 20.00, 5),
  (2, 1, 'Objectives and research questions', 'Clarity, specificity and answerability of the stated objectives.',                                    15.00, 5),
  (2, 2, 'Methodology and research design',   'Soundness of the design, sampling, instruments and analysis plan.',                                   20.00, 5),
  (2, 3, 'Results and discussion',       'Rigour of the analysis and whether the conclusions follow from the findings.',                             20.00, 5),
  (2, 4, 'Contribution to the field',    'Originality and the contribution the work makes to existing knowledge.',                                   15.00, 5),
  (2, 5, 'Technical writing quality',    'Organisation, clarity, and adherence to the prescribed format and citation style.',                        10.00, 5);
