-- Dedicated Ethics Committee accounts and proposal-level protocol assignments.
-- Ethics reviewers are intentionally separate from research-paper reviewers.

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_users_role;

ALTER TABLE users
  ADD CONSTRAINT chk_users_role
    CHECK (role IN ('admin','coordinator','faculty','staff','director','executive','external_reviewer','ethics_reviewer'));

CREATE TABLE IF NOT EXISTS ethics_reviewer_profiles (
  user_id       INT(10) UNSIGNED NOT NULL,
  first_name    VARCHAR(100) NOT NULL,
  last_name     VARCHAR(100) NOT NULL,
  institution   VARCHAR(255) NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_ethics_reviewer_profile_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ethics_review_assignments (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id   INT UNSIGNED NOT NULL,
  reviewer_id   INT UNSIGNED NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'pending',
  due_date      DATE NULL,
  assigned_by   INT UNSIGNED NULL,
  assigned_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at    DATETIME NULL,
  UNIQUE KEY uq_ethics_assignment (proposal_id, reviewer_id),
  INDEX idx_ethics_assignment_reviewer (reviewer_id, status),
  CONSTRAINT fk_ethics_assignment_proposal
    FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE,
  CONSTRAINT fk_ethics_assignment_reviewer
    FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ethics_assignment_assigned_by
    FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
