-- ============================================================
-- Migration 035: Persist the rest of the submission form
-- ============================================================
-- Audit finding A-10. The submission form rendered required-looking radio
-- groups for Research Cluster, DOST Priority Agenda, Socioeconomic Objective
-- and the SDG goal/target/indicator drill-down, then dropped every one of them
-- on submit: the values were held in React state and never appended to the
-- FormData, and three of them had no column to land in.
--
-- These columns give them somewhere to go. All are nullable — existing
-- proposals predate the fields, and the Proposal track does not ask for the
-- DOST agenda questions at all.
-- ============================================================

ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS research_cluster VARCHAR(150) DEFAULT NULL
    COMMENT 'EVSU research cluster (In-House Review track)',
  ADD COLUMN IF NOT EXISTS priority_agenda VARCHAR(150) DEFAULT NULL
    COMMENT 'EVSU/DOST priority research agenda',
  ADD COLUMN IF NOT EXISTS socioeconomic_objective VARCHAR(150) DEFAULT NULL
    COMMENT 'DOST Survey socioeconomic objective classification';

-- The SDG selection is a drill-down (Goal -> Target -> Indicator), not a flat
-- multi-select. sdg_number already stores the goal; these carry the rest.
ALTER TABLE proposal_sdgs
  ADD COLUMN IF NOT EXISTS target_code VARCHAR(10) DEFAULT NULL
    COMMENT 'e.g. "1.1" — the SDG target under sdg_number',
  ADD COLUMN IF NOT EXISTS indicator_code VARCHAR(20) DEFAULT NULL
    COMMENT 'e.g. "1.1.1" — the indicator under target_code';
