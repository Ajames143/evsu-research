-- 076_faculty_clearance.sql
--
-- Faculty research clearance.
--
-- The workflow this serves: output is entered throughout the cycle (a
-- publication recorded on 20 May 2026, say), and when the clearance month
-- comes round the faculty member is cleared against what the system already
-- holds. Nothing is re-entered at clearance time — the record is read, not
-- rebuilt.
--
-- Two tables because a clearance has to be answerable *later*: "was this
-- member cleared in June 2026, and on what evidence?" A live computation
-- cannot answer that once someone adds another publication in July, so the
-- counts are snapshotted onto the clearance row when the period is run.
--
-- What makes a member cleared is the rank threshold already in
-- research_requirements (063) — clearance introduces no second set of
-- numbers to keep in step.
--
-- `cutoff_on` is the heart of it. Output counts when it was *recorded* in the
-- system (created_at), not when it was published: 8 of 9 publications on this
-- install carry only a year, so counting by publication date would credit a
-- paper entered in May to the 1st of January and make "entered before the
-- deadline" unanswerable. See clearanceRepository's RECORDED_BY.

CREATE TABLE IF NOT EXISTS `clearance_periods` (
  `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(150) NOT NULL COMMENT 'e.g. "June 2026 Clearance"',
  `cycle_year` SMALLINT(5) UNSIGNED NOT NULL,
  `counts_from` DATE DEFAULT NULL
    COMMENT 'Start of the window output must have been recorded in; NULL means no lower bound',
  `cutoff_on` DATE NOT NULL
    COMMENT 'Output must have been recorded on or before this date to count',
  `is_open` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` INT(10) UNSIGNED DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_clearance_period_name` (`name`),
  KEY `idx_clearance_period_year` (`cycle_year`),
  CONSTRAINT `fk_clearance_period_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per faculty member per period, holding the computed verdict, the
-- evidence it rested on, and any override.
--
-- `status` is what the thresholds decided; `override_status` is what a human
-- decided instead. The effective verdict is the override when present — kept
-- as two columns rather than one so an override never erases what the system
-- would have said on its own.
CREATE TABLE IF NOT EXISTS `faculty_clearances` (
  `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `period_id` INT(10) UNSIGNED NOT NULL,
  `faculty_id` INT(10) UNSIGNED NOT NULL,
  `status` ENUM('cleared', 'not_cleared') NOT NULL,
  `academic_rank` VARCHAR(100) DEFAULT NULL,
  `min_proposals` INT(10) UNSIGNED NOT NULL DEFAULT 0,
  `min_publications` INT(10) UNSIGNED NOT NULL DEFAULT 0,
  `min_completed_papers` INT(10) UNSIGNED NOT NULL DEFAULT 0,
  `actual_proposals` INT(10) UNSIGNED NOT NULL DEFAULT 0,
  `actual_publications` INT(10) UNSIGNED NOT NULL DEFAULT 0,
  `actual_completed` INT(10) UNSIGNED NOT NULL DEFAULT 0,
  `override_status` ENUM('cleared', 'not_cleared') DEFAULT NULL,
  `override_reason` TEXT DEFAULT NULL,
  `override_by` INT(10) UNSIGNED DEFAULT NULL,
  `override_at` TIMESTAMP NULL DEFAULT NULL,
  `computed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_clearance_period_faculty` (`period_id`, `faculty_id`),
  KEY `idx_clearance_faculty` (`faculty_id`),
  CONSTRAINT `fk_clearance_period` FOREIGN KEY (`period_id`) REFERENCES `clearance_periods` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_clearance_faculty` FOREIGN KEY (`faculty_id`) REFERENCES `faculty` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_clearance_override_user` FOREIGN KEY (`override_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
