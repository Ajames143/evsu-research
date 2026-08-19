-- 026_faculty_campus.sql
-- Lets each faculty member select their own School/Campus.
--
-- Until now `campus` lived only on `departments`, so a faculty member's
-- campus was whatever their department carried — not selectable, and wrong
-- for anyone teaching at a campus other than their department's home one.
-- This adds the field to `faculty` itself so Settings > Profile can offer
-- the same six-campus choice the Research Hearing form already uses
-- (server/constants/workflow.js CAMPUS_OPTIONS).
--
-- Backfilled from departments.campus so nobody's displayed campus changes
-- on deploy; departments.campus is left in place as the fallback for
-- faculty who have not made a choice yet.

ALTER TABLE faculty
  ADD COLUMN campus VARCHAR(50) NULL AFTER department_id;

UPDATE faculty f
  JOIN departments d ON d.id = f.department_id
   SET f.campus = d.campus
 WHERE f.campus IS NULL AND d.campus IS NOT NULL;
