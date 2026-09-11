-- 067_publication_date_status_file.sql
--
-- Three changes to `publications`, all driven by how the office actually files
-- a paper:
--
-- 1. The exact date of publication, not just the year. `publication_year` stays
--    and is kept in step with it by the service (YEAR of the date), because the
--    analytics and compliance queries group by year and a paper's year is what
--    a report asks for. Existing rows keep their year with a NULL date rather
--    than being backfilled to 1 January, which would invent a precision the
--    record never had.
--
-- 2. Status widens from "completed" to what became of the output: a paper that
--    was handed to a partner is a technology transfer, one that reached a
--    market is commercialized. 'completed' stays the default and the meaning of
--    an ordinary paper.
--
-- 3. One optional PDF of the paper itself, stored the way a policy issuance is
--    — the file's columns live on the row, since there is at most one.

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS `publication_date` DATE NULL AFTER `publication_year`,
  ADD COLUMN IF NOT EXISTS `file_name`   VARCHAR(255) NULL AFTER `url`,
  ADD COLUMN IF NOT EXISTS `file_path`   VARCHAR(500) NULL AFTER `file_name`,
  ADD COLUMN IF NOT EXISTS `file_size`   INT UNSIGNED NULL AFTER `file_path`,
  ADD COLUMN IF NOT EXISTS `uploaded_at` TIMESTAMP NULL DEFAULT NULL AFTER `file_size`;

CREATE INDEX IF NOT EXISTS `idx_publication_date` ON publications (`publication_date`);
