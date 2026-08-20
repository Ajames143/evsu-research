-- 029_ethics_review.sql
-- Ethics/IRB clearance, tracked independently of the research-hearing /
-- in-house-review workflow in constants/workflow.js — a proposal can be
-- approved on its research merits while its ethics protocol is still
-- pending, so this is a separate gate rather than another `stage` value.
-- One current-state row per proposal (like a status flag, not a log);
-- decision history is already covered by audit_log once the route logs
-- each update, so no separate history table.

CREATE TABLE IF NOT EXISTS proposal_ethics_reviews (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id      INT UNSIGNED NOT NULL,
  protocol_number  VARCHAR(50) NULL,
  submission_date  DATE NULL,
  reviewer_id      INT UNSIGNED NULL,
  status           VARCHAR(20) NOT NULL DEFAULT 'not_submitted',
                    -- not_submitted | pending | approved | revision_required | rejected
  decision_date    DATE NULL,
  remarks          VARCHAR(1000) NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE KEY uq_ethics_proposal (proposal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
