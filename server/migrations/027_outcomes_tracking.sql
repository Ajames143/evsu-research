-- 027_outcomes_tracking.sql
-- Structured outcome indicators and milestones per proposal, distinct from
-- the free-text progress_updates log — indicators carry a measurable target
-- (with an optional baseline) and a history of actual readings against it;
-- milestones are discrete dated checkpoints. "Overdue"/"on track" are never
-- stored, only derived from due_date/status at query time.

CREATE TABLE IF NOT EXISTS proposal_indicators (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id    INT UNSIGNED NOT NULL,
  name           VARCHAR(200) NOT NULL,
  unit           VARCHAR(50)  NULL,
  baseline_value DECIMAL(14,2) NULL,
  target_value   DECIMAL(14,2) NOT NULL,
  target_date    DATE NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at     TIMESTAMP NULL,

  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE,
  KEY idx_indicators_proposal (proposal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS indicator_readings (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  indicator_id  INT UNSIGNED NOT NULL,
  actual_value  DECIMAL(14,2) NOT NULL,
  as_of_date    DATE NOT NULL,
  remarks       VARCHAR(500) NULL,
  recorded_by   INT UNSIGNED NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (indicator_id) REFERENCES proposal_indicators(id) ON DELETE CASCADE,
  FOREIGN KEY (recorded_by)  REFERENCES users(id) ON DELETE SET NULL,
  KEY idx_readings_indicator (indicator_id, as_of_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS proposal_milestones (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id   INT UNSIGNED NOT NULL,
  title         VARCHAR(200) NOT NULL,
  due_date      DATE NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'pending',  -- pending | in_progress | done
  completed_at  TIMESTAMP NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at    TIMESTAMP NULL,

  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE,
  KEY idx_milestones_proposal (proposal_id, due_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
