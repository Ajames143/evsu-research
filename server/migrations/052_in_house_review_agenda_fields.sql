-- ============================================================
-- Migration 052: In-House Review agenda + Type of Research fields
-- ============================================================
-- The last of the EVSU In-House Review Submission form's required radio
-- groups that had nowhere to land. Type of Research, the URDEA agenda and
-- the agenda's target/indicator drill-down were rendered as starred
-- questions, appended to the FormData on submit, and then dropped on
-- arrival because no column existed for them — the same shape of defect
-- 036 fixed for On-going?/Published?.
--
-- Cluster is not added here: it already has a home in research_cluster
-- (035), which the service was simply reading under the wrong request
-- field name.
--
-- Target and indicator store the official UN wording, not a code — the
-- catalogue in client/src/utils/sdgCatalog.js is what the form offers and
-- its longest target runs to ~570 characters, so both are TEXT.
--
-- All nullable: the Proposal track never asks any of these, and every
-- submission made before this migration was never asked either.
-- ============================================================

ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS type_of_research VARCHAR(50) DEFAULT NULL
    COMMENT 'DOST Survey: Basic Research | Applied Research | Experimental Development',
  ADD COLUMN IF NOT EXISTS urdea_agenda VARCHAR(150) DEFAULT NULL
    COMMENT 'University R&D and Extension Agenda the paper belongs to',
  ADD COLUMN IF NOT EXISTS urdea_target TEXT DEFAULT NULL
    COMMENT 'Selected target of urdea_agenda (full UN wording)',
  ADD COLUMN IF NOT EXISTS urdea_indicator TEXT DEFAULT NULL
    COMMENT 'Selected indicator of urdea_target (full UN wording)';
