-- Publications are records of work that has been published, so there is no
-- meaningful "ongoing" state for them: every row is completed. Backfills the
-- rows that still carry the old default and makes 'completed' the default for
-- new ones, so the column matches what the API now writes.

UPDATE publications SET status = 'completed' WHERE status <> 'completed';

ALTER TABLE publications
  MODIFY COLUMN `status` varchar(20) NOT NULL DEFAULT 'completed';
