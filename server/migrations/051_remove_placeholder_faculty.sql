-- 051_remove_placeholder_faculty.sql
-- Removes the "Unassigned (Migrated Proposals)" placeholder faculty created by
-- seed_faculty_from_presenters.js. It was only ever a parking spot for proposals
-- orphaned when the demo roster was swapped for the real presenter list, and
-- migration 032 already moved the real ones off it. What is left on it is test
-- data ("jdkajdadada", "Audit Test SDG Proposal", "A Complete Paper"), which the
-- cascade below removes along with the placeholder.
--
-- Deleting the users row is enough: faculty.user_id and
-- research_proposals.instructor_id are both ON DELETE CASCADE, so the faculty
-- profile, its proposals, and every child of those proposals go with it.
--
-- Keyed on the placeholder email rather than a hardcoded id, and a no-op on
-- re-run / on databases that never had the placeholder.

DELETE FROM users WHERE email = 'migrated.proposals@evsu.edu.ph';

-- The catch-all "Unassigned" department the placeholder lived in is left in
-- place: the real presenter accounts seeded alongside it are still assigned
-- there until an admin corrects them.
