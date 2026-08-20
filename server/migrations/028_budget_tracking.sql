-- 028_budget_tracking.sql
-- Fund utilization tracking. research_proposals.budget already holds the
-- total approved amount; this adds the breakdown (allocation by category)
-- and the actual spend against it (expenditures, each subject to
-- admin/coordinator approval before counting toward utilization).
-- Utilization % is computed at query time from these two tables, not stored.

CREATE TABLE IF NOT EXISTS proposal_budget_lines (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id      INT UNSIGNED NOT NULL,
  category         VARCHAR(100) NOT NULL,
  allocated_amount DECIMAL(14,2) NOT NULL,
  notes            VARCHAR(500) NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at       TIMESTAMP NULL,

  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE,
  KEY idx_budget_lines_proposal (proposal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS proposal_expenditures (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id      INT UNSIGNED NOT NULL,
  budget_line_id   INT UNSIGNED NULL,
  amount           DECIMAL(14,2) NOT NULL,
  expense_date     DATE NOT NULL,
  description      VARCHAR(500) NOT NULL,
  recorded_by      INT UNSIGNED NOT NULL,
  approval_status  VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  approved_by      INT UNSIGNED NULL,
  approved_at      TIMESTAMP NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at       TIMESTAMP NULL,

  FOREIGN KEY (proposal_id)    REFERENCES research_proposals(id)     ON DELETE CASCADE,
  FOREIGN KEY (budget_line_id) REFERENCES proposal_budget_lines(id)  ON DELETE SET NULL,
  FOREIGN KEY (recorded_by)    REFERENCES users(id),
  FOREIGN KEY (approved_by)    REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_expenditures_proposal (proposal_id),
  KEY idx_expenditures_line (budget_line_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
