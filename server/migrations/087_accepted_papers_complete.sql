-- ============================================================
-- 087: accepted complete papers are completed research
-- ============================================================
-- The chat's Version 1 flow ends a complete paper at "Accepted as Completed
-- Research"; it has no implementation phase. Acceptance now moves a paper
-- straight to 'completed' (constants/workflow.js), so papers left at
-- 'approved' or 'ongoing' by the old flow are completed too, keeping their
-- approval date as the completion date where none was recorded.
--
-- The new stages 'review_completed' and 'deferred' need no schema change:
-- research_proposals.stage is a VARCHAR and both map to status 'under_review'.
-- ============================================================

UPDATE research_proposals
   SET stage = 'completed',
       status = 'completed',
       completed_at = COALESCE(completed_at, approved_at, stage_changed_at),
       stage_changed_at = NOW()
 WHERE submission_type = 'complete_paper'
   AND stage IN ('approved', 'ongoing');
