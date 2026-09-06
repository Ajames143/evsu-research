-- 058_ethics_decision_history.sql
-- Adds an append-only audit trail for every ethics decision.
-- The live status stays in proposal_ethics_reviews (one row per proposal);
-- every call to PATCH /:proposalId/decision also writes a row here so that
-- the full decision history is preserved even when a protocol is resubmitted
-- and decided on multiple times.

CREATE TABLE IF NOT EXISTS proposal_ethics_decision_history (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id   INT UNSIGNED NOT NULL,
  reviewer_id   INT UNSIGNED NULL,
  status        VARCHAR(20)  NOT NULL,
  remarks       VARCHAR(1000) NULL,
  decided_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (proposal_id) REFERENCES proposal_ethics_reviews(proposal_id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE SET NULL,

  INDEX idx_eth_hist_proposal (proposal_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
