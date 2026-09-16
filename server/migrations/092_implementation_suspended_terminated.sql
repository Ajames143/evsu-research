-- ============================================================
-- 092: Suspended and Terminated research
-- ============================================================
-- The Version 1 implementation statuses are Not Started, Ongoing – On
-- Schedule, Ongoing – Delayed, Due Soon, Past Due, Completed, Suspended and
-- Terminated. All but the last two are read from the dates and progress
-- (server/domain/implementationStatus.js); Suspended and Terminated are
-- decisions ORME records, so they are stored as stages with a legacy status
-- of their own.
-- ============================================================

ALTER TABLE research_proposals
  MODIFY status ENUM('draft','submitted','under_review','approved','rejected','revision','ongoing','completed','suspended','terminated')
    NOT NULL DEFAULT 'draft';

ALTER TABLE research_proposals
  DROP CONSTRAINT IF EXISTS chk_proposals_status;

ALTER TABLE research_proposals
  ADD CONSTRAINT chk_proposals_status
    CHECK (status IN ('draft','submitted','under_review','revision','approved','ongoing','completed','rejected','suspended','terminated'));

ALTER TABLE research_proposals
  DROP CONSTRAINT IF EXISTS chk_proposals_stage;

ALTER TABLE research_proposals
  ADD CONSTRAINT chk_proposals_stage
    CHECK (stage IN ('draft','submitted','research_hearing','in_house_review','review_completed',
                     'revision','deferred','approved','ongoing','completed','rejected','suspended','terminated'));

ALTER TABLE reviews
  DROP CONSTRAINT IF EXISTS chk_reviews_decision;

ALTER TABLE reviews
  ADD CONSTRAINT chk_reviews_decision
    CHECK (decision IN ('approve','revise','reject','completed','reopen','defer','complete_review',
                        'suspend','resume','terminate'));
