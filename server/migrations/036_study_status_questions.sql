-- ============================================================
-- Migration 036: On-going / Published screening questions
-- ============================================================
-- The remaining half of audit finding A-10. The In-House Review form asks
-- "On-going?" and "Published?" as required radio groups, then discarded both
-- answers: they lived in React state, were never sent, and had no column.
--
-- Nullable because every proposal created before this migration was never
-- asked, and the Proposal track does not ask at all.
-- ============================================================

ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS is_ongoing_study TINYINT(1) DEFAULT NULL
    COMMENT '1 = study is on-going, 0 = not, NULL = not asked',
  ADD COLUMN IF NOT EXISTS is_published_study TINYINT(1) DEFAULT NULL
    COMMENT '1 = study is published, 0 = not, NULL = not asked';
