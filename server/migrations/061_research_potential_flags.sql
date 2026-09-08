-- 061_research_potential_flags.sql
-- Forward-looking tags a coordinator, director, or the faculty owner can set
-- on a proposal: is this output a candidate to pursue further, independent of
-- its workflow stage. Same shape as is_ongoing_study/is_published_study.

ALTER TABLE research_proposals
  ADD COLUMN funding_eligible TINYINT(1) NOT NULL DEFAULT 0
    COMMENT 'Candidate for external funding (CHED/DOST/etc.)' AFTER is_published_study,
  ADD COLUMN tech_transfer_potential TINYINT(1) NOT NULL DEFAULT 0
    COMMENT 'Candidate for a tech-transfer case' AFTER funding_eligible,
  ADD COLUMN commercialization_potential TINYINT(1) NOT NULL DEFAULT 0
    COMMENT 'Candidate for commercialization' AFTER tech_transfer_potential;
