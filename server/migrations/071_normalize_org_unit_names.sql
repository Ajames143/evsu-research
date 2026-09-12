-- ============================================================
-- Migration 071: normalise campus and school names to the canonical list
--
-- The canonical vocabulary is the one client/src/utils/constants.js shipped
-- (CAMPUS_OPTIONS / SCHOOL_OPTIONS) and migration 069 seeded: EVSU's main
-- campus is "Main", and the academic units are "School of …".
--
-- The live data had drifted from it. 40 faculty and 19 departments carried
-- "Tacloban" — the city the main campus sits in, entered as if it were the
-- campus name — and three proposals were filed against "College of
-- Engineering" / "College of Technology" rather than the "School of …" names
-- the picker offers.
--
-- Migration 070 handled that drift by adopting the odd values into the
-- campuses/schools tables, which kept everyone's profile saveable but left
-- two names for one campus. This migration does the opposite and better
-- thing: it rewrites the data to the canonical name, then removes the
-- adopted rows, so each campus and school appears exactly once and the two
-- tables match the seeded list.
--
-- 070 stays in place as the safety net for any *other* drifted value an
-- install might hold — adopting an unknown campus is still better than
-- leaving a faculty member unable to save the profile they already have.
-- Values this migration maps are simply normalised afterwards.
--
-- The UPDATEs are keyed on the old value, so re-running is a no-op, and the
-- DELETEs run last — after nothing references those rows any more.
-- ============================================================

-- ── Campus: "Tacloban" is the main campus ──
UPDATE `faculty`     SET `campus` = 'Main' WHERE `campus` = 'Tacloban';
UPDATE `departments` SET `campus` = 'Main' WHERE `campus` = 'Tacloban';

-- Submitted proposals are normally left as filed, but this is a correction to
-- the campus's name rather than a change of campus: the record still names
-- the same place.
UPDATE `research_proposals` SET `presenter_campus` = 'Main' WHERE `presenter_campus` = 'Tacloban';

-- ── School: the "College of …" spellings of two schools ──
UPDATE `research_proposals` SET `presenter_college` = 'School of Engineering'
 WHERE `presenter_college` = 'College of Engineering';
UPDATE `research_proposals` SET `presenter_college` = 'School of Technology'
 WHERE `presenter_college` = 'College of Technology';

-- ── Drop the now-unreferenced duplicates migration 070 adopted ──
DELETE FROM `campuses` WHERE `name` = 'Tacloban';
DELETE FROM `schools`  WHERE `name` IN ('College of Engineering', 'College of Technology');

-- Leave `departments`.`college` alone: it is a separate "College of …"
-- taxonomy that the schools list has never fed (see domain/orgUnit.js).
