-- ============================================================
-- Migration 070: adopt the campuses and schools already in use
--
-- Migration 069 seeded the campus table from CAMPUS_OPTIONS, the constant it
-- replaced. The live data does not match that constant: the roster holds
-- "Tacloban" for 40 faculty and 19 departments, a value CAMPUS_OPTIONS never
-- listed (it shipped "Main" for the same campus).
--
-- That gap matters now that the table — not the constant — is the authority.
-- OrgUnitService.assertKnown rejects a campus that is not an active row, so
-- without this backfill every faculty member in Tacloban would be told
-- "Invalid campus selection." when saving the profile they already have, and
-- their campus would be missing from every filter.
--
-- So: adopt every campus and school name the data actually uses. Sort order
-- 100+ keeps the adopted rows below the seeded list; an admin can reorder,
-- rename or retire them from System Configuration afterwards. INSERT IGNORE
-- against the unique name key makes each statement a no-op where the row is
-- already there, so this is safe to re-run.
-- ============================================================

-- Re-assert the seeded campus list. An install that hard-deleted one of these
-- rows before its references existed gets it back; everywhere else this is a
-- no-op.
INSERT IGNORE INTO `campuses` (`name`, `sort_order`) VALUES
  ('Main', 1), ('Burauen', 2), ('Carigara', 3), ('Dulag', 4), ('Ormoc', 5), ('Tanauan', 6);

-- Campuses named by faculty profiles.
INSERT IGNORE INTO `campuses` (`name`, `sort_order`)
SELECT DISTINCT TRIM(`campus`), 100 FROM `faculty`
 WHERE `campus` IS NOT NULL AND TRIM(`campus`) <> '';

-- Campuses named by departments.
INSERT IGNORE INTO `campuses` (`name`, `sort_order`)
SELECT DISTINCT TRIM(`campus`), 100 FROM `departments`
 WHERE `campus` IS NOT NULL AND TRIM(`campus`) <> '';

-- Campuses recorded on submitted proposals, so a historical value stays
-- selectable rather than being silently unavailable on the next edit.
INSERT IGNORE INTO `campuses` (`name`, `sort_order`)
SELECT DISTINCT TRIM(`presenter_campus`), 100 FROM `research_proposals`
 WHERE `presenter_campus` IS NOT NULL AND TRIM(`presenter_campus`) <> ''
   AND CHAR_LENGTH(TRIM(`presenter_campus`)) <= 100;

-- The same for the "College of Presenter" list the schools table now feeds.
INSERT IGNORE INTO `schools` (`name`, `sort_order`)
SELECT DISTINCT TRIM(`presenter_college`), 100 FROM `research_proposals`
 WHERE `presenter_college` IS NOT NULL AND TRIM(`presenter_college`) <> ''
   AND CHAR_LENGTH(TRIM(`presenter_college`)) <= 150;
