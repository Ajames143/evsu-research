-- 060_policy_proposal_source.sql
-- Lets a policy record cite the research proposal that led to it, mirroring
-- tech_transfers.proposal_id / commercialization_records.proposal_id. Nullable
-- because most policies are institutional issuances not tied to one study.

ALTER TABLE policies
  ADD COLUMN source_proposal_id INT UNSIGNED NULL AFTER supersedes_id,
  ADD FOREIGN KEY (source_proposal_id) REFERENCES research_proposals(id) ON DELETE SET NULL,
  ADD KEY idx_policies_source_proposal (source_proposal_id);
