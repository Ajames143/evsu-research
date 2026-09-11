-- 068_publication_utilization.sql
--
-- Splits apart two things migration 067 had wrongly folded into one column.
--
-- A publication's status is, and stays, 'completed' — the work is published,
-- there is no other state for it to be in. What varies is what happened to the
-- output afterwards: it may have been handed to a partner (technology transfer)
-- or taken to a market (commercialized), and most papers were neither. That is
-- a second fact about the same row, not a different status: a paper is
-- "completed, and technology transferred", never one instead of the other.
--
-- Rows that 067 parked in the status column are moved across and their status
-- put back to 'completed'.

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS `utilization` VARCHAR(30) NOT NULL DEFAULT 'none' AFTER `status`;
                            -- none | technology_transfer | commercialized

UPDATE publications
   SET utilization = status
 WHERE status IN ('technology_transfer', 'commercialized');

UPDATE publications
   SET status = 'completed'
 WHERE status <> 'completed';

CREATE INDEX IF NOT EXISTS `idx_publication_utilization` ON publications (`utilization`);
