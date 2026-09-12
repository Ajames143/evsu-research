-- ============================================================
-- Migration 071: the faculty member who heads each school
--
-- Admins had no way to record who runs a school, so nothing in the system
-- could answer "who is the head of the School of Engineering?" — the roster
-- only knew a person's department and campus.
--
-- The headship is stored as a column on `schools` rather than a flag on
-- `faculty` because it is a property of the school: one school has one head,
-- and moving the headship is a single UPDATE that cannot leave two people
-- claiming it. The faculty side stays derived — User Management and the
-- faculty profile read the designation back out of this column, so there is no
-- second copy to keep in sync.
--
-- ON DELETE SET NULL: a school outlives the person heading it, so deleting the
-- faculty row clears the headship instead of blocking the delete or removing
-- the school.
-- ============================================================

ALTER TABLE `schools`
  ADD COLUMN IF NOT EXISTS `head_faculty_id` int(10) unsigned DEFAULT NULL
    COMMENT 'Faculty member designated head of this school; NULL = vacant'
    AFTER `campus_id`;

-- The foreign key brings its own index, so no separate KEY is declared.
ALTER TABLE `schools`
  ADD CONSTRAINT `fk_schools_head` FOREIGN KEY (`head_faculty_id`) REFERENCES `faculty` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
