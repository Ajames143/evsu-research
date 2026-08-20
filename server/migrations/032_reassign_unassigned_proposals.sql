-- 032_reassign_unassigned_proposals.sql
-- All 8 currently-active proposals are still parked on faculty id 26, the
-- "Unassigned (Migrated Proposals)" placeholder created by an earlier data
-- migration. That placeholder has no real user behind it in any meaningful
-- sense (login only, no roster presence otherwise), so ownership, dashboards
-- filtered by instructor, and per-faculty proposal counts are all wrong for
-- these records. Reassigns each to a distinct real faculty member from the
-- roster (arbitrary pick — there's no source data indicating true authorship)
-- so the demo data landing in migration 033 has real owners to attach to.
--
-- Each UPDATE is guarded on instructor_id = 26 so re-running is a no-op.

UPDATE research_proposals SET instructor_id = 27, updated_at = NOW() WHERE id = 1  AND instructor_id = 26; -- Ira Gem Albasin
UPDATE research_proposals SET instructor_id = 28, updated_at = NOW() WHERE id = 2  AND instructor_id = 26; -- Daniel Amida
UPDATE research_proposals SET instructor_id = 29, updated_at = NOW() WHERE id = 3  AND instructor_id = 26; -- Doretta Aniñon
UPDATE research_proposals SET instructor_id = 30, updated_at = NOW() WHERE id = 4  AND instructor_id = 26; -- Medeliza Avenir
UPDATE research_proposals SET instructor_id = 31, updated_at = NOW() WHERE id = 5  AND instructor_id = 26; -- Mary Ann Balagasay
UPDATE research_proposals SET instructor_id = 32, updated_at = NOW() WHERE id = 6  AND instructor_id = 26; -- Reynalyn Barbosa
UPDATE research_proposals SET instructor_id = 33, updated_at = NOW() WHERE id = 7  AND instructor_id = 26; -- Marites Bardelas
UPDATE research_proposals SET instructor_id = 34, updated_at = NOW() WHERE id = 13 AND instructor_id = 26; -- Belinda Basas
