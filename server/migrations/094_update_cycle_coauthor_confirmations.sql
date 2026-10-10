-- Migration 094: Allow co-author confirmations in update cycles
--
-- Previously update_cycle_confirmations had UNIQUE KEY uq_cycle_record (cycle_id, record_type, record_id).
-- When a proposal had multiple co-authors, only one faculty member could confirm the record,
-- preventing co-authors from recording their own answers and submitting their update cycle.
--
-- This migration updates the unique key to (cycle_id, faculty_id, record_type, record_id)
-- so each faculty member can independently confirm "No change" or "Updated" in their cycle.

SET @prev_uq = (
  SELECT CONSTRAINT_NAME
    FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'update_cycle_confirmations'
     AND CONSTRAINT_NAME = 'uq_cycle_record'
   LIMIT 1
);

SET @drop_stmt = IF(@prev_uq IS NOT NULL,
  'ALTER TABLE update_cycle_confirmations DROP INDEX uq_cycle_record',
  'SELECT 1'
);
PREPARE stmt FROM @drop_stmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @new_uq = (
  SELECT CONSTRAINT_NAME
    FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'update_cycle_confirmations'
     AND CONSTRAINT_NAME = 'uq_cycle_faculty_record'
   LIMIT 1
);

SET @add_stmt = IF(@new_uq IS NULL,
  'ALTER TABLE update_cycle_confirmations ADD UNIQUE KEY uq_cycle_faculty_record (cycle_id, faculty_id, record_type, record_id)',
  'SELECT 1'
);
PREPARE stmt2 FROM @add_stmt;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
