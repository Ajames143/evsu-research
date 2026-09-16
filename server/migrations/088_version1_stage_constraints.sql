-- ============================================================
-- 088: widen CHECK constraints for the Version 1 stages and roles
-- ============================================================
-- Migration 017 pinned the allowed values of three columns, and the code has
-- since outgrown them:
--
--  * research_proposals.stage — 'review_completed' (Hearing / Review
--    Completed, awaiting the outcome) and 'deferred' (Deferred, heard again
--    later) are new stages in constants/workflow.js.
--  * reviews.decision — the decision history now records 'defer' and
--    'complete_review' as well.
--  * users.role — 'executive' (migration 085) was never added, so an
--    Executive account could not be saved.
--
-- Dropping and re-adding is the only way to change a CHECK; IF EXISTS keeps
-- a partially applied run repeatable.
-- ============================================================

ALTER TABLE research_proposals
  DROP CONSTRAINT IF EXISTS chk_proposals_stage;

ALTER TABLE research_proposals
  ADD CONSTRAINT chk_proposals_stage
    CHECK (stage IN ('draft','submitted','research_hearing','in_house_review','review_completed',
                     'revision','deferred','approved','ongoing','completed','rejected'));

ALTER TABLE reviews
  DROP CONSTRAINT IF EXISTS chk_reviews_decision;

ALTER TABLE reviews
  ADD CONSTRAINT chk_reviews_decision
    CHECK (decision IN ('approve','revise','reject','completed','reopen','defer','complete_review'));

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_users_role;

ALTER TABLE users
  ADD CONSTRAINT chk_users_role
    CHECK (role IN ('admin','coordinator','faculty','staff','director','executive'));
