-- ============================================================
-- Migration 045: publication types and faculty-linked co-authors
-- ============================================================
-- `publications` recorded one shape of output: a title, an index list, a
-- year and a URL. That is roughly a journal article with half its
-- bibliographic detail missing, and it had nowhere at all to put a book or
-- a chapter in an edited book — the two other kinds of output faculty
-- actually report.
--
-- `publication_type` splits the table into the three forms, and each gains
-- the fields that only make sense for it:
--
--   journal_article  journal_name, volume_no, issue_no
--   book_chapter     publisher
--   book             publisher, isbn
--
-- The columns are nullable and shared rather than split into side tables:
-- a chapter simply leaves the journal columns NULL. routes/publications.js
-- clears the columns that do not belong to the chosen type on every write,
-- so a row retyped from article to book does not keep a stale volume no.
-- Existing rows predate the distinction and are all journal articles, which
-- is what the column default backfills them as.
--
-- Co-authors were a free-text VARCHAR (migration 043). A name typed by hand
-- cannot be linked back to the colleague's own record, so a co-authored
-- paper counted for exactly one person. `publication_co_authors` links the
-- co-author to their faculty account; the 043 text column stays for
-- co-authors from outside the institution, who have no account to link to.
-- ============================================================

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS publication_type VARCHAR(30) NOT NULL DEFAULT 'journal_article' AFTER title,
  ADD COLUMN IF NOT EXISTS journal_name VARCHAR(255) DEFAULT NULL AFTER publication_type,
  ADD COLUMN IF NOT EXISTS volume_no VARCHAR(50) DEFAULT NULL AFTER journal_name,
  ADD COLUMN IF NOT EXISTS issue_no VARCHAR(50) DEFAULT NULL AFTER volume_no,
  ADD COLUMN IF NOT EXISTS publisher VARCHAR(255) DEFAULT NULL AFTER issue_no,
  ADD COLUMN IF NOT EXISTS isbn VARCHAR(30) DEFAULT NULL AFTER publisher;

CREATE TABLE IF NOT EXISTS `publication_co_authors` (
  `publication_id` int(10) unsigned NOT NULL,
  `faculty_id`     int(10) unsigned NOT NULL,
  PRIMARY KEY (`publication_id`,`faculty_id`),
  KEY `idx_faculty_id` (`faculty_id`),
  CONSTRAINT `publication_co_authors_ibfk_1` FOREIGN KEY (`publication_id`) REFERENCES `publications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `publication_co_authors_ibfk_2` FOREIGN KEY (`faculty_id`) REFERENCES `faculty` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
