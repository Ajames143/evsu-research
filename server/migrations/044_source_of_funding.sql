-- ============================================================
-- Migration 044: Source of Funding (DOST Survey)
-- ============================================================
-- The In-House Review submission form asks "Source of Funding" (a radio
-- group) plus one PHP amount per possible source, all required information
-- for the DOST Survey on R&D Expenditure & Human Resources (Public Higher
-- Education Sector). Nullable — existing proposals predate the fields, and
-- the Proposal track does not ask for them.
-- ============================================================

ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS source_of_funding VARCHAR(50) DEFAULT NULL
    COMMENT 'DOST Survey source of funding (In-House Review track)',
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
