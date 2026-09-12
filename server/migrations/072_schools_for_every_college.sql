-- ============================================================
-- Migration 072: a school for every college, and the presenter rows that
--                predate the auto-fill
--
-- Campus and College of Presenter are now answered from the presenter's own
-- profile (domain/presenter.js resolves departments.college to the schools
-- list). That resolution only matched 31 of the 50 roster names, because six
-- colleges had no school counterpart to resolve to — a presenter from the
-- College of Nursing was offered an empty College picker.
--
-- These six complete the list, so all 50 resolve. Deliberately exact
-- counterparts: "School of Industrial Technology" is added rather than
-- letting "College of Industrial Technology" fall through to the existing
-- "School of Technology", which is a different unit. The same for
-- "School of Management" beside "School of Management & Entrepreneurship".
--
-- The second half corrects the five submissions filed before the form filled
-- these in, where one presenter is on record under two campuses and two
-- colleges (Main / School of Engineering and Tanauan / School of Technology).
-- Their profile — and the values confirmed for the correction — is Tanauan,
-- School of Engineering. Matched by profile rather than by a bare id so the
-- statement says who it is about.
-- ============================================================

INSERT IGNORE INTO `schools` (`name`, `sort_order`) VALUES
  ('School of Agriculture', 8),
  ('School of Criminology', 9),
  ('School of Hospitality Management', 10),
  ('School of Industrial Technology', 11),
  ('School of Management', 12),
  ('School of Nursing', 13);

UPDATE `research_proposals`
   SET `presenter_campus`  = 'Tanauan',
       `presenter_college` = 'School of Engineering'
 WHERE `presenter_name` IS NOT NULL
   AND `instructor_id` = (
     SELECT `id` FROM `faculty`
      WHERE `first_name` = 'Aljon' AND `last_name` = 'Abines'
      LIMIT 1
   );
