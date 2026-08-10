-- ============================================================
-- Migration 006: Co-investigators
-- ============================================================

CREATE TABLE IF NOT EXISTS co_investigators (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id  INT UNSIGNED NOT NULL,
  instructor_id INT UNSIGNED,                  -- NULL if external
  name         VARCHAR(150) NOT NULL,          -- Denormalized display name
  email        VARCHAR(255),
  role         VARCHAR(100) DEFAULT 'Co-Investigator',
  is_external  TINYINT(1) DEFAULT 0,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (proposal_id)   REFERENCES research_proposals(id) ON DELETE CASCADE,
  FOREIGN KEY (instructor_id) REFERENCES instructors(id) ON DELETE SET NULL,
  INDEX idx_coinv_proposal (proposal_id),
  INDEX idx_coinv_instructor (instructor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
