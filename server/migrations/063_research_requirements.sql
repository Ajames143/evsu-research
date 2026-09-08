-- 063_research_requirements.sql
-- Rank-based research output thresholds, set by the RMEO Head based on
-- university policy decided externally — this system only records and
-- tracks compliance against them, it does not decide the thresholds.
-- One current value per rank (no history); measured per calendar/cycle year
-- using the fields research_proposals.cycle_year / publications.publication_year
-- already use everywhere else, rather than inventing a semester calendar this
-- codebase has never had.

CREATE TABLE IF NOT EXISTS research_requirements (
  id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  academic_rank         VARCHAR(100) NOT NULL,
  min_proposals         INT UNSIGNED NOT NULL DEFAULT 0,
  min_publications      INT UNSIGNED NOT NULL DEFAULT 0,
  min_completed_papers  INT UNSIGNED NOT NULL DEFAULT 0,
  updated_by            INT UNSIGNED NULL,
  created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uq_requirement_rank (academic_rank),
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
