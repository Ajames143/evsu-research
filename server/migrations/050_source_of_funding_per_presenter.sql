-- ============================================================
-- Migration 050: Source of Funding — per Presenter, not per proposal
-- ============================================================
-- Migration 044 put "Source of Funding" on research_proposals as one answer
-- for the whole submission. The paper form actually repeats the question per
-- Presenter (like Highest Qualifications, Specialization, Age, Sex and Time
-- Spent already do) — adding a presenter grows another Source of Funding
-- block, not just one shared answer. Move it onto proposal_dost_entries,
-- alongside those other per-person DOST Survey fields, and drop the
-- now-unused proposal-level columns.
-- ============================================================

ALTER TABLE proposal_dost_entries
  ADD COLUMN IF NOT EXISTS source_of_funding VARCHAR(50) DEFAULT NULL
    COMMENT 'DOST Survey source of funding, per presenter',
  ADD COLUMN IF NOT EXISTS funding_amount_institution DECIMAL(14,2) DEFAULT NULL
    COMMENT 'PHP amount if from Institution''s Own Funds',
  ADD COLUMN IF NOT EXISTS funding_amount_other_gov DECIMAL(14,2) DEFAULT NULL
    COMMENT 'PHP amount if from Other Government Funds',
  ADD COLUMN IF NOT EXISTS funding_amount_private DECIMAL(14,2) DEFAULT NULL
    COMMENT 'PHP amount if from Private Funds',
  ADD COLUMN IF NOT EXISTS funding_amount_foreign DECIMAL(14,2) DEFAULT NULL
    COMMENT 'PHP amount if from Foreign Funds',
  ADD COLUMN IF NOT EXISTS funding_amount_other_sources DECIMAL(14,2) DEFAULT NULL
    COMMENT 'PHP amount if from Other Sources';

ALTER TABLE research_proposals
  DROP COLUMN IF EXISTS source_of_funding,
  DROP COLUMN IF EXISTS funding_amount_institution,
  DROP COLUMN IF EXISTS funding_amount_other_gov,
  DROP COLUMN IF EXISTS funding_amount_private,
  DROP COLUMN IF EXISTS funding_amount_foreign,
  DROP COLUMN IF EXISTS funding_amount_other_sources;
