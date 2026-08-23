-- ============================================================
-- Migration 041: Allow a rejected submission to be reopened
-- ============================================================
-- Rejection was terminal: `TRANSITIONS.rejected` was an empty list, so a
-- submission turned away at a hearing had no route back into the system at
-- all — no appeal, no reconsideration, not even for a decision recorded in
-- error. The workflow now allows exactly one move out of `rejected`, back to
-- `revision`, so the work returns to the proponent to answer what it was
-- turned away for rather than jumping straight back into the queue.
--
-- That move is recorded as a review row with decision 'reopen', which the
-- CHECK constraint added in migration 017 currently forbids. Widen it.
--
-- Dropping and re-adding is the only way to change a CHECK in MySQL 8; the
-- IF EXISTS makes the drop idempotent so a partially applied run can be
-- repeated safely.
-- ============================================================

ALTER TABLE reviews
  DROP CONSTRAINT IF EXISTS chk_reviews_decision;

ALTER TABLE reviews
  ADD CONSTRAINT chk_reviews_decision
    CHECK (decision IN ('approve','revise','reject','completed','reopen'));
