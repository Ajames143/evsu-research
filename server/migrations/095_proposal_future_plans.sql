-- Structured intended pathways and optional narrative for proposal/complete-paper records.
-- These fields describe plans only; actual outputs remain in their dedicated tables.
ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS future_plan_pathways TEXT NULL
    COMMENT 'JSON array of intended research-output pathways' AFTER funding_eligible,
  ADD COLUMN IF NOT EXISTS future_plans TEXT NULL
    COMMENT 'Optional researcher narrative for intended next steps' AFTER future_plan_pathways;
