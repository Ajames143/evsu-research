CREATE TABLE IF NOT EXISTS research_evaluations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  proposal_id INT UNSIGNED NOT NULL,
  evaluator_id INT UNSIGNED NOT NULL,
  result VARCHAR(24) NOT NULL,
  findings TEXT NOT NULL,
  evaluated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_research_evaluation_result
    CHECK (result IN ('compliant', 'needs_follow_up', 'non_compliant')),
  CONSTRAINT fk_research_evaluation_proposal
    FOREIGN KEY (proposal_id) REFERENCES research_proposals(id),
  CONSTRAINT fk_research_evaluation_user
    FOREIGN KEY (evaluator_id) REFERENCES users(id),
  INDEX ix_research_evaluations_proposal (proposal_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
