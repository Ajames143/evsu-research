-- ============================================================
-- Baseline schema (executed by 000_baseline_schema.js — not a migration itself)
-- ============================================================
-- The schema every later migration assumes exists. Before this file the
-- repository had no way to create a database from scratch: 001_add_indexes.sql
-- indexed tables that nothing created, so 'npm run db:migrate' against an empty
-- database failed on its first statement.
--
-- Generated from the production schema at the point migration 033 was applied,
-- so a fresh database provisioned from this file is already at 033. The JS
-- wrapper (000_baseline_schema.js) marks 001-033 applied when it creates the
-- schema, and does nothing at all on a database that already has one.
--
-- Every statement is CREATE TABLE IF NOT EXISTS / INSERT IGNORE, so re-running
-- this file is a no-op rather than an error.
--
-- The two dead tables present in the legacy schema (chat_messages,
-- co_investigators - superseded by messages and submission_authors) are
-- deliberately omitted.
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `audit_log` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned DEFAULT NULL,
  `action` varchar(50) NOT NULL COMMENT 'e.g. create, update, delete, login, status_change',
  `entity` varchar(50) NOT NULL COMMENT 'e.g. proposal, review, user, instructor',
  `entity_id` int(10) unsigned DEFAULT NULL COMMENT 'ID of the affected entity',
  `old_values` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL COMMENT 'Previous state (for updates)' CHECK (json_valid(`old_values`)),
  `new_values` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL COMMENT 'New state (for creates/updates)' CHECK (json_valid(`new_values`)),
  `ip_address` varchar(45) DEFAULT NULL COMMENT 'Client IP address',
  `user_agent` varchar(500) DEFAULT NULL COMMENT 'Client User-Agent header',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_audit_user` (`user_id`),
  KEY `idx_audit_entity` (`entity`,`entity_id`),
  KEY `idx_audit_action` (`action`),
  KEY `idx_audit_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `conversation_participants` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `conversation_id` int(10) unsigned NOT NULL,
  `user_id` int(10) unsigned NOT NULL,
  `last_read_at` timestamp NULL DEFAULT NULL,
  `joined_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_conv_user` (`conversation_id`,`user_id`),
  KEY `idx_part_user` (`user_id`),
  KEY `idx_part_conv` (`conversation_id`),
  CONSTRAINT `conversation_participants_ibfk_1` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `conversation_participants_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cp_conversation` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cp_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `conversations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `type` enum('direct','proposal_group') NOT NULL DEFAULT 'direct',
  `proposal_id` int(10) unsigned DEFAULT NULL,
  `name` varchar(150) DEFAULT NULL,
  `created_by` int(10) unsigned NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `created_by` (`created_by`),
  KEY `idx_conv_type` (`type`),
  KEY `idx_conv_proposal` (`proposal_id`),
  KEY `idx_conv_updated` (`updated_at`),
  CONSTRAINT `conversations_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE,
  CONSTRAINT `conversations_ibfk_2` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `departments` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `code` varchar(20) NOT NULL,
  `college` varchar(150) NOT NULL,
  `campus` varchar(100) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_departments_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `dissemination_records` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned DEFAULT NULL,
  `publication_id` int(10) unsigned DEFAULT NULL,
  `instructor_id` int(10) unsigned NOT NULL,
  `type` varchar(30) NOT NULL,
  `title` varchar(300) NOT NULL,
  `venue_or_outlet` varchar(200) DEFAULT NULL,
  `event_date` date DEFAULT NULL,
  `url` varchar(500) DEFAULT NULL,
  `description` varchar(1000) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_dissemination_proposal` (`proposal_id`),
  KEY `idx_dissemination_instructor` (`instructor_id`),
  KEY `idx_dissemination_publication` (`publication_id`),
  CONSTRAINT `dissemination_records_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE SET NULL,
  CONSTRAINT `dissemination_records_ibfk_2` FOREIGN KEY (`publication_id`) REFERENCES `publications` (`id`) ON DELETE SET NULL,
  CONSTRAINT `dissemination_records_ibfk_3` FOREIGN KEY (`instructor_id`) REFERENCES `faculty` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `faculty` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `department_id` int(10) unsigned NOT NULL,
  `campus` varchar(50) DEFAULT NULL,
  `employee_id` varchar(50) DEFAULT NULL,
  `first_name` varchar(100) NOT NULL,
  `middle_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) NOT NULL,
  `is_mentor` tinyint(1) NOT NULL DEFAULT 0,
  `academic_rank` varchar(100) DEFAULT NULL COMMENT 'e.g. Instructor, Asst. Prof, Assoc. Prof, Professor',
  `specialization` varchar(255) DEFAULT NULL,
  `highest_degree` varchar(150) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `bio` text DEFAULT NULL,
  `photo` varchar(255) DEFAULT NULL COMMENT 'Relative path to profile photo',
  `google_scholar_url` varchar(255) DEFAULT NULL,
  `orcid` varchar(50) DEFAULT NULL,
  `scopus_url` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_instructors_user` (`user_id`),
  UNIQUE KEY `uk_instructors_employee` (`employee_id`),
  KEY `idx_instructors_dept` (`department_id`),
  CONSTRAINT `fk_instructors_dept` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `fk_instructors_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `indicator_readings` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `indicator_id` int(10) unsigned NOT NULL,
  `actual_value` decimal(14,2) NOT NULL,
  `as_of_date` date NOT NULL,
  `remarks` varchar(500) DEFAULT NULL,
  `recorded_by` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `recorded_by` (`recorded_by`),
  KEY `idx_readings_indicator` (`indicator_id`,`as_of_date`),
  CONSTRAINT `indicator_readings_ibfk_1` FOREIGN KEY (`indicator_id`) REFERENCES `proposal_indicators` (`id`) ON DELETE CASCADE,
  CONSTRAINT `indicator_readings_ibfk_2` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `ip_address` varchar(45) NOT NULL,
  `success` tinyint(1) DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_attempts_email` (`email`,`created_at`),
  KEY `idx_attempts_ip` (`ip_address`,`created_at`),
  KEY `idx_login_attempts_email_created` (`email`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `message_attachments` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `message_id` int(10) unsigned NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `file_path` varchar(500) NOT NULL,
  `file_size` int(10) unsigned NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_attach_msg` (`message_id`),
  CONSTRAINT `fk_attachments_message` FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `messages` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `conversation_id` int(10) unsigned NOT NULL,
  `sender_id` int(10) unsigned NOT NULL,
  `content` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `is_deleted` tinyint(1) DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_msg_conv` (`conversation_id`,`created_at`),
  KEY `idx_msg_sender` (`sender_id`),
  CONSTRAINT `fk_messages_conversation` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_messages_sender` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `messages_ibfk_1` FOREIGN KEY (`conversation_id`) REFERENCES `conversations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `messages_ibfk_2` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `type` enum('proposal','review','progress','system') NOT NULL DEFAULT 'system',
  `icon` varchar(50) DEFAULT 'fa-bell',
  `link` varchar(500) DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_notifications_user` (`user_id`,`is_read`),
  KEY `idx_notif_created` (`created_at`),
  CONSTRAINT `fk_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL,
  `token_hash` char(64) NOT NULL COMMENT 'SHA-256 of the raw token',
  `expires_at` datetime NOT NULL,
  `used_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_token_hash` (`token_hash`),
  KEY `idx_prt_user` (`user_id`),
  KEY `idx_prt_expires` (`expires_at`),
  CONSTRAINT `fk_prt_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `presenter_names` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `progress_updates` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `milestone` varchar(255) NOT NULL,
  `percentage` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `remarks` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_progress_proposal` (`proposal_id`),
  CONSTRAINT `fk_progress_proposal` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_budget_lines` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `category` varchar(100) NOT NULL,
  `allocated_amount` decimal(14,2) NOT NULL,
  `notes` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_budget_lines_proposal` (`proposal_id`),
  CONSTRAINT `proposal_budget_lines_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_categories` (
  `proposal_id` int(10) unsigned NOT NULL,
  `category_id` int(10) unsigned NOT NULL,
  PRIMARY KEY (`proposal_id`,`category_id`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `proposal_categories_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE,
  CONSTRAINT `proposal_categories_ibfk_2` FOREIGN KEY (`category_id`) REFERENCES `research_categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_documents` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `doc_type` varchar(30) NOT NULL DEFAULT 'attachment',
  `file_name` varchar(255) NOT NULL,
  `file_path` varchar(500) NOT NULL,
  `file_size` int(10) unsigned NOT NULL DEFAULT 0 COMMENT 'Size in bytes',
  `file_type` varchar(100) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_documents_proposal` (`proposal_id`),
  CONSTRAINT `fk_documents_proposal` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_dost_entries` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `entry_role` varchar(10) NOT NULL,
  `sort_order` int(10) unsigned NOT NULL DEFAULT 0,
  `name` varchar(200) DEFAULT NULL,
  `qualification` varchar(150) DEFAULT NULL,
  `specialization` varchar(100) DEFAULT NULL,
  `age` smallint(5) unsigned DEFAULT NULL,
  `sex` varchar(20) DEFAULT NULL,
  `time_spent_percent` tinyint(3) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_dost_proposal` (`proposal_id`,`entry_role`,`sort_order`),
  CONSTRAINT `proposal_dost_entries_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_ethics_reviews` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `protocol_number` varchar(50) DEFAULT NULL,
  `submission_date` date DEFAULT NULL,
  `reviewer_id` int(10) unsigned DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'not_submitted',
  `decision_date` date DEFAULT NULL,
  `remarks` varchar(1000) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ethics_proposal` (`proposal_id`),
  KEY `reviewer_id` (`reviewer_id`),
  CONSTRAINT `proposal_ethics_reviews_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE,
  CONSTRAINT `proposal_ethics_reviews_ibfk_2` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_expenditures` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `budget_line_id` int(10) unsigned DEFAULT NULL,
  `amount` decimal(14,2) NOT NULL,
  `expense_date` date NOT NULL,
  `description` varchar(500) NOT NULL,
  `recorded_by` int(10) unsigned NOT NULL,
  `approval_status` varchar(20) NOT NULL DEFAULT 'pending',
  `approved_by` int(10) unsigned DEFAULT NULL,
  `approved_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `recorded_by` (`recorded_by`),
  KEY `approved_by` (`approved_by`),
  KEY `idx_expenditures_proposal` (`proposal_id`),
  KEY `idx_expenditures_line` (`budget_line_id`),
  CONSTRAINT `proposal_expenditures_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE,
  CONSTRAINT `proposal_expenditures_ibfk_2` FOREIGN KEY (`budget_line_id`) REFERENCES `proposal_budget_lines` (`id`) ON DELETE SET NULL,
  CONSTRAINT `proposal_expenditures_ibfk_3` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`),
  CONSTRAINT `proposal_expenditures_ibfk_4` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_indicators` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `name` varchar(200) NOT NULL,
  `unit` varchar(50) DEFAULT NULL,
  `baseline_value` decimal(14,2) DEFAULT NULL,
  `target_value` decimal(14,2) NOT NULL,
  `target_date` date DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_indicators_proposal` (`proposal_id`),
  CONSTRAINT `proposal_indicators_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_milestones` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `title` varchar(200) NOT NULL,
  `due_date` date NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `completed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_milestones_proposal` (`proposal_id`,`due_date`),
  CONSTRAINT `proposal_milestones_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `proposal_sdgs` (
  `proposal_id` int(10) unsigned NOT NULL,
  `sdg_number` tinyint(3) unsigned NOT NULL,
  PRIMARY KEY (`proposal_id`,`sdg_number`),
  CONSTRAINT `proposal_sdgs_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `publications` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `instructor_id` int(10) unsigned NOT NULL,
  `title` varchar(500) NOT NULL,
  `index_type` varchar(30) NOT NULL DEFAULT 'non_indexed',
  `status` varchar(20) NOT NULL DEFAULT 'ongoing',
  `publication_year` smallint(5) unsigned DEFAULT NULL,
  `url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_instructor_id` (`instructor_id`),
  KEY `idx_status` (`status`),
  KEY `idx_deleted_at` (`deleted_at`),
  CONSTRAINT `publications_ibfk_1` FOREIGN KEY (`instructor_id`) REFERENCES `faculty` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reminder_log` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `reminder_type` varchar(40) NOT NULL,
  `entity_type` varchar(30) NOT NULL,
  `entity_id` int(10) unsigned NOT NULL,
  `reminder_date` date NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reminder` (`reminder_type`,`entity_type`,`entity_id`,`reminder_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `research_categories` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `color` varchar(7) DEFAULT '#8B1218' COMMENT 'Hex color for UI badge',
  `icon` varchar(50) DEFAULT 'fa-folder',
  `is_active` tinyint(1) DEFAULT 1,
  `sort_order` smallint(5) unsigned DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`),
  UNIQUE KEY `slug` (`slug`),
  KEY `idx_cat_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `research_proposals` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `instructor_id` int(10) unsigned NOT NULL,
  `submission_type` varchar(20) NOT NULL DEFAULT 'proposal',
  `cycle_year` smallint(5) unsigned DEFAULT NULL,
  `quarter` tinyint(3) unsigned DEFAULT NULL,
  `presenter_name` varchar(200) DEFAULT NULL,
  `presenter_campus` varchar(50) DEFAULT NULL,
  `presenter_college` varchar(150) DEFAULT NULL,
  `proponents` text DEFAULT NULL,
  `title` varchar(500) NOT NULL,
  `abstract` text NOT NULL,
  `objectives` text NOT NULL,
  `methodology` text NOT NULL,
  `expected_output` text DEFAULT NULL,
  `budget` decimal(12,2) DEFAULT 0.00,
  `funding_source` varchar(150) DEFAULT NULL,
  `start_date` date DEFAULT NULL,
  `end_date` date DEFAULT NULL,
  `status` enum('draft','submitted','under_review','approved','rejected','revision','ongoing','completed') NOT NULL DEFAULT 'draft',
  `stage` varchar(30) NOT NULL DEFAULT 'draft',
  `stage_changed_at` timestamp NULL DEFAULT NULL,
  `progress_percent` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `submitted_at` datetime DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_proposals_instructor` (`instructor_id`),
  KEY `idx_proposals_status` (`status`),
  KEY `idx_proposals_submitted` (`submitted_at`),
  KEY `idx_proposals_deleted` (`deleted_at`),
  KEY `idx_proposals_cycle` (`submission_type`,`cycle_year`,`quarter`),
  KEY `idx_proposals_stage` (`stage`),
  CONSTRAINT `fk_proposals_instructor` FOREIGN KEY (`instructor_id`) REFERENCES `faculty` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_proposals_status` CHECK (`status` in ('draft','submitted','under_review','revision','approved','ongoing','completed','rejected')),
  CONSTRAINT `chk_proposals_stage` CHECK (`stage` in ('draft','submitted','research_hearing','in_house_review','revision','approved','ongoing','completed','rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reviews` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `reviewer_id` int(10) unsigned NOT NULL COMMENT 'users.id of coordinator/admin',
  `decision` varchar(20) NOT NULL,
  `stage` varchar(30) DEFAULT NULL,
  `comments` text NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_reviews_proposal` (`proposal_id`),
  KEY `idx_reviews_reviewer` (`reviewer_id`),
  CONSTRAINT `fk_reviews_proposal` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_reviews_reviewer` FOREIGN KEY (`reviewer_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_reviews_decision` CHECK (`decision` in ('approve','revise','reject','completed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `submission_authors` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `proposal_id` int(10) unsigned NOT NULL,
  `instructor_id` int(10) unsigned DEFAULT NULL,
  `name` varchar(150) NOT NULL,
  `email` varchar(255) DEFAULT NULL,
  `author_role` varchar(10) NOT NULL DEFAULT 'co',
  `affiliation` varchar(150) DEFAULT NULL,
  `sort_order` int(10) unsigned NOT NULL DEFAULT 0,
  `is_external` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_author_per_proposal` (`proposal_id`,`instructor_id`),
  KEY `idx_authors_proposal` (`proposal_id`,`sort_order`),
  KEY `instructor_id` (`instructor_id`),
  CONSTRAINT `submission_authors_ibfk_1` FOREIGN KEY (`proposal_id`) REFERENCES `research_proposals` (`id`) ON DELETE CASCADE,
  CONSTRAINT `submission_authors_ibfk_2` FOREIGN KEY (`instructor_id`) REFERENCES `faculty` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_authors_role` CHECK (`author_role` in ('lead','co'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_settings` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `setting_key` varchar(100) NOT NULL,
  `setting_value` text DEFAULT NULL,
  `description` varchar(255) DEFAULT NULL,
  `updated_by` int(10) unsigned DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `setting_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_notification_prefs` (
  `user_id` int(10) unsigned NOT NULL,
  `proposal_updates` tinyint(1) NOT NULL DEFAULT 1,
  `progress_reminders` tinyint(1) NOT NULL DEFAULT 1,
  `announcements` tinyint(1) NOT NULL DEFAULT 1,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_notif_prefs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `role` varchar(20) NOT NULL,
  `position` varchar(20) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `last_login` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`),
  KEY `idx_users_role` (`role`),
  KEY `idx_users_active` (`is_active`),
  CONSTRAINT `chk_users_role` CHECK (`role` in ('admin','coordinator','faculty','staff','director'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Reference data ───────────────────────────────────────────────────────────
-- Departments, research categories, system settings and the presenter roster.
-- No user accounts: create the first admin with scripts/create-admin.js.

INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (1,'Computer Science','CS','College of Engineering',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (2,'Information Technology','IT','College of Engineering',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (3,'Civil Engineering','CE','College of Engineering',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (4,'Electrical Engineering','EE','College of Engineering',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (5,'Mechanical Engineering','ME','College of Engineering',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (6,'Education','ED','College of Education',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (7,'Agriculture','AG','College of Agriculture',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (8,'Business Administration','BA','College of Management',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (9,'Accountancy','ACC','College of Management',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (10,'Nursing','NR','College of Nursing',NULL,'2026-08-04 18:12:53','2026-08-04 18:12:53');
INSERT IGNORE INTO `departments` (`id`, `name`, `code`, `college`, `campus`, `created_at`, `updated_at`) VALUES (11,'Unassigned','UNASSIGNED','Unassigned',NULL,'2026-08-19 12:49:04','2026-08-19 12:49:04');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (1,'Applied Sciences','applied-sciences',NULL,'#8B1218','fa-flask',1,1,'2026-08-10 05:35:48');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (2,'Social Sciences','social-sciences',NULL,'#1E3A8A','fa-users',1,2,'2026-08-10 05:35:48');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (3,'Education Research','education-research',NULL,'#D97706','fa-graduation-cap',1,3,'2026-08-10 05:35:48');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (4,'Health & Medicine','health-medicine',NULL,'#059669','fa-heartbeat',1,4,'2026-08-10 05:35:48');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (5,'Engineering','engineering',NULL,'#7C3AED','fa-cogs',1,5,'2026-08-10 05:35:48');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (6,'Information Technology','information-technology',NULL,'#0891B2','fa-laptop-code',1,6,'2026-08-10 05:35:48');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (7,'Agriculture','agriculture',NULL,'#65A30D','fa-seedling',1,7,'2026-08-10 05:35:48');
INSERT IGNORE INTO `research_categories` (`id`, `name`, `slug`, `description`, `color`, `icon`, `is_active`, `sort_order`, `created_at`) VALUES (8,'Business & Management','business-management',NULL,'#DB2777','fa-chart-line',1,8,'2026-08-10 05:35:48');
INSERT IGNORE INTO `system_settings` (`id`, `setting_key`, `setting_value`, `description`, `updated_by`, `updated_at`) VALUES (1,'system_name','EVSU Research Portal','Display name of the system',NULL,'2026-08-18 11:16:34');
INSERT IGNORE INTO `system_settings` (`id`, `setting_key`, `setting_value`, `description`, `updated_by`, `updated_at`) VALUES (2,'max_upload_size_mb','10','Maximum file upload size in MB',NULL,'2026-08-18 11:16:34');
INSERT IGNORE INTO `system_settings` (`id`, `setting_key`, `setting_value`, `description`, `updated_by`, `updated_at`) VALUES (3,'email_notifications','false','Enable email notifications',NULL,'2026-08-18 11:16:34');
INSERT IGNORE INTO `system_settings` (`id`, `setting_key`, `setting_value`, `description`, `updated_by`, `updated_at`) VALUES (4,'maintenance_mode','false','Enable maintenance mode',NULL,'2026-08-18 11:16:34');
INSERT IGNORE INTO `system_settings` (`id`, `setting_key`, `setting_value`, `description`, `updated_by`, `updated_at`) VALUES (5,'default_user_role','faculty','Default role for new registrations',NULL,'2026-08-18 11:16:34');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (1,'Albasin, Ira Gem ','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (2,'Amida, Daniel','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (3,'Aniñon, Doretta','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (4,'Avenir, Medeliza','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (5,'Balagasay, Mary Ann','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (6,'Barbosa, Reynalyn','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (7,'Bardelas, Marites','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (8,'Basas, Belinda','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (9,'Batan, Michael','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (10,'Cabo, Yolanda C.','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (11,'Caminoc, Sofio Rocky','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (12,'Campos, Greg','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (13,'Carillo, Vicente Jr','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (14,'Cornillez, Eduardo Edu ','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (15,'Del Pilar, Egbert','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (16,'Dumrigue, Grace','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (17,'Eguillos, Emelita','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (18,'Fabre, Ma. Chona','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (19,'Garnica, Bryan Dino Lester','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (20,'Legaspi, Deolito','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (21,'Miranda, Meldrid','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (22,'Meniano, Aiza','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (23,'Negros, Jeffrey','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (24,'Paler, Ramelito','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (25,'Pedrera, James','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (26,'Picson, Teodora','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (27,'Tilana, Jerome','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (28,'Treceñe, Jasten Kenneth','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (29,'Villero, Meg Anne','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (30,'Abides, Ralph Jerico','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (31,'Abines, Aljon','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (32,'Alcober, Paul Mikie','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (33,'Badajos, Jude Michael','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (34,'Catindoy, Catherine B.','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (35,'Dela Cruz, Melissa','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (36,'Enderio, Rex Vincent','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (37,'Gultian, Erap','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (38,'Malate, Zosilyn','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (39,'Malquisto, Nikki','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (40,'Militante, Mary Grace','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (41,'Pedrosa, Cathy Faye','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (42,'Regis, Mia Rica','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (43,'Sucre, Dallo','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (44,'Sudario, Samuel','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (45,'Villanueva, John Paul','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (46,'Operio, Javier','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (47,'Mercado, Jessa M.','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (48,'Refuerzo, Rose Anna ','2026-08-18 15:48:18');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (51,'Cinco, Loreta','2026-08-19 05:28:24');
INSERT IGNORE INTO `presenter_names` (`id`, `name`, `created_at`) VALUES (52,'Perez, Marilou','2026-08-19 05:28:24');

SET FOREIGN_KEY_CHECKS = 1;
