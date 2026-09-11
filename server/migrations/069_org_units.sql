-- ============================================================
-- Migration 069: admin-managed campuses and schools
--
-- Campus and school were hard-coded string arrays duplicated in
-- client/src/utils/constants.js (CAMPUS_OPTIONS, SCHOOL_OPTIONS) and
-- server/constants/workflow.js (CAMPUS_OPTIONS). Every new EVSU campus or
-- re-named school therefore needed a code change and a redeploy, and the two
-- copies could drift apart.
--
-- These two tables move both lists into data so the System Configuration
-- screen can edit them at runtime, using the same soft-retire shape
-- research_categories and form_options already use: a retired row disappears
-- from the dropdowns but never vanishes from the records that referenced it.
--
-- Campus and school are stored on other tables as display strings
-- (departments.campus, faculty.campus, research_proposals.presenter_campus,
-- call_schedules.host_campuses), not as foreign keys. That is deliberate and
-- unchanged here: a submitted proposal keeps the campus text it was filed
-- with even if the campus is later renamed. OrgUnitService rewrites the two
-- live profile columns (faculty.campus, departments.campus) on rename; the
-- historical submission fields are left as filed.
-- ============================================================

CREATE TABLE IF NOT EXISTS `campuses` (
  `id`         int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name`       varchar(100) NOT NULL COMMENT 'Display string written to faculty.campus etc.',
  `code`       varchar(20)  DEFAULT NULL,
  `address`    varchar(200) DEFAULT NULL,
  `is_active`  tinyint(1)   NOT NULL DEFAULT 1,
  `sort_order` int(11)      NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_campus_name` (`name`),
  KEY `idx_campus_active` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schools` (
  `id`         int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name`       varchar(150) NOT NULL,
  `code`       varchar(20)  DEFAULT NULL,
  `campus_id`  int(10) unsigned DEFAULT NULL COMMENT 'Home campus; NULL = university-wide',
  `is_active`  tinyint(1)   NOT NULL DEFAULT 1,
  `sort_order` int(11)      NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_school_name` (`name`),
  KEY `idx_school_active` (`is_active`, `sort_order`),
  KEY `idx_school_campus` (`campus_id`),
  CONSTRAINT `fk_schools_campus` FOREIGN KEY (`campus_id`) REFERENCES `campuses` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seeded from the arrays these tables replace, so an existing install offers
-- exactly the choices it did before — only now they are editable.
INSERT IGNORE INTO `campuses` (`name`, `sort_order`) VALUES
  ('Main', 1), ('Burauen', 2), ('Carigara', 3), ('Dulag', 4), ('Ormoc', 5), ('Tanauan', 6);

INSERT IGNORE INTO `schools` (`name`, `sort_order`) VALUES
  ('School of Technology', 1),
  ('School of Arts & Science', 2),
  ('School of Engineering', 3),
  ('School of Education', 4),
  ('School of Architecture & Allied Machine', 5),
  ('School of Accountancy', 6),
  ('School of Management & Entrepreneurship', 7);
