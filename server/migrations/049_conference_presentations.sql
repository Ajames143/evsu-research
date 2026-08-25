-- ============================================================
-- Migration 049: Conference presentations — structured fields + documents
-- ============================================================
-- A conference presentation was stored as a generic dissemination_records row
-- (migration 030): a title, a free-text `venue_or_outlet`, a date. That is
-- enough to say a talk happened and nothing more. What the office actually has
-- to report on a presentation is its *reach* — regional, national or
-- international — and who convened it, and neither had a column.
--
-- Two columns close that gap, both nullable because the other three
-- dissemination types (patent, citation, media_coverage) share this table and
-- have no use for either:
--
--   presentation_type  regional | national | international
--   organizer          the body that convened the conference
--
-- `venue_or_outlet` is reused as the title of the conference rather than being
-- duplicated by a new `conference_title`: for a presentation row it already
-- held exactly that, and every existing row stays correct.
--
-- The paperwork behind a presentation is the second half. A presented paper
-- carries four distinct documents — the abstract, the acceptance from the
-- organizer, the travel authority the university issued, and the certificate
-- given at the event — and they arrive at different times: the abstract and
-- acceptance before the trip, the certificate after it. So they are rows in a
-- side table, not four columns, and a record is complete when the last one
-- lands rather than on the day it is created.
--
-- One current file per type per record: re-uploading an abstract replaces the
-- abstract. The route enforces that (it deletes the superseded row and its
-- file), and the unique key makes it true in the schema as well.
--
-- Written idempotently (IF NOT EXISTS) because MySQL DDL is not transactional
-- and a part-applied run must be repeatable.
-- ============================================================

ALTER TABLE dissemination_records
  ADD COLUMN IF NOT EXISTS presentation_type VARCHAR(20) DEFAULT NULL AFTER type,
  ADD COLUMN IF NOT EXISTS organizer VARCHAR(200) DEFAULT NULL AFTER venue_or_outlet;

CREATE TABLE IF NOT EXISTS presentation_documents (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  record_id     INT UNSIGNED NOT NULL,

  -- abstract | acceptance | travel_authority | certificate
  doc_type      VARCHAR(30) NOT NULL,

  file_name     VARCHAR(255) NOT NULL,
  file_path     VARCHAR(500) NOT NULL,
  file_size     INT UNSIGNED NULL,
  file_type     VARCHAR(100) NULL,
  uploaded_by   INT UNSIGNED NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- ON DELETE CASCADE only fires on a hard delete. Dissemination records are
  -- soft-deleted (deleted_at), so the rows survive alongside the record they
  -- belong to and come back with it if it is ever restored.
  FOREIGN KEY (record_id)   REFERENCES dissemination_records(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id)                 ON DELETE SET NULL,
  UNIQUE KEY uq_presentation_doc (record_id, doc_type),
  KEY idx_presentation_doc_record (record_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
