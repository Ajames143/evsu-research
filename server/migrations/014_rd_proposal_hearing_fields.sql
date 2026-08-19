-- 014_rd_proposal_hearing_fields.sql
-- Adds the fields captured by the EVSU R&D Proposal Submission (Google Form)
-- used for the Research Hearing: who presents (name/campus/college, which
-- may differ from the lead author), a free-text proponents list, and which
-- UN Sustainable Development Goals the paper addresses. Proposals only —
-- Complete Papers (In-House Review) don't use these fields.

ALTER TABLE research_proposals
  ADD COLUMN presenter_name    VARCHAR(200) NULL AFTER quarter,
  ADD COLUMN presenter_campus  VARCHAR(50)  NULL AFTER presenter_name,
  ADD COLUMN presenter_college VARCHAR(150) NULL AFTER presenter_campus,
  ADD COLUMN proponents        TEXT         NULL AFTER presenter_college;

CREATE TABLE IF NOT EXISTS proposal_sdgs (
  proposal_id INT UNSIGNED NOT NULL,
  sdg_number  TINYINT UNSIGNED NOT NULL,   -- 1..17
  PRIMARY KEY (proposal_id, sdg_number),
  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The Endorsement PDF needs no schema change — proposal_documents.doc_type
-- (added in 013) is a free VARCHAR; it just gets a new value, 'endorsement'.
