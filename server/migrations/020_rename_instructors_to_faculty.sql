-- ============================================================
-- Migration 020: Rename instructors table to faculty
-- ============================================================
-- MySQL/MariaDB's RENAME TABLE automatically repoints every FOREIGN KEY
-- that references the old table name (publications.instructor_id,
-- submission_authors.instructor_id, research_proposals.instructor_id),
-- so no constraint redefinition is needed here. Column names
-- (instructor_id, etc.) are left unchanged — only the table identifier
-- moves, matching the app-code rename in routes/faculty.js.
-- ============================================================

RENAME TABLE instructors TO faculty;
