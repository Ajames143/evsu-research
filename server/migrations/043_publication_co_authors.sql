-- ============================================================
-- Migration 043: Co-authors on publications
-- ============================================================
-- Publications only ever recorded a single owning instructor_id — there was
-- nowhere to record collaborators. The faculty-facing publications table had
-- an "Author" column header with no field behind it (dead column, always
-- blank). Add a free-text co_authors column, matching how
-- research_proposals.proponents already records collaborators as a simple
-- comma-separated name list rather than a full authorship table.
-- ============================================================

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS co_authors VARCHAR(500) DEFAULT NULL AFTER instructor_id;
