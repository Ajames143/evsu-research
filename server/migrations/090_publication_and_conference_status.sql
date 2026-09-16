-- ============================================================
-- 090: publication and conference pipelines
-- ============================================================
-- A publication row used to mean "published", and a conference row
-- "presented". The Version 1 spec follows each one before it gets there:
--
-- publications.publication_status:
--   not_submitted, submitted, under_review, revision, accepted, published
-- dissemination_records.conference_status (conference presentations only):
--   not_submitted, submitted, accepted, presented, published_in_proceedings
--
-- Only published papers count as publications, and only presented papers
-- (or ones published in proceedings) as presentations. publications.status
-- stays in step — 'completed' when published, 'in_progress' before — so every
-- existing report query that counts status = 'completed' keeps meaning
-- "published" without being rewritten.
--
-- Every existing row was entered as published or presented, so it keeps
-- that meaning.
-- ============================================================

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS publication_status VARCHAR(20) NOT NULL DEFAULT 'published' AFTER status;

ALTER TABLE dissemination_records
  ADD COLUMN IF NOT EXISTS conference_status VARCHAR(30) NULL AFTER presentation_type;

UPDATE dissemination_records
   SET updated_at = updated_at, conference_status = 'presented'
 WHERE type = 'conference_presentation' AND conference_status IS NULL;
