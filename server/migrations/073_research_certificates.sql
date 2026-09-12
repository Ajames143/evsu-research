-- 073_research_certificates.sql
--
-- Adds support for Research Certification requests for published papers.
-- Faculty can request an official certificate for a published paper;
-- Admins/RMEO staff verify, approve & generate a computer-generated unique ID certificate,
-- notify the faculty that the certificate is ready for pickup at RMEO,
-- and allow viewing / printing the certificate as a PDF.

CREATE TABLE IF NOT EXISTS `research_certificates` (
  `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `certificate_id` VARCHAR(50) NOT NULL,
  `publication_id` INT(10) UNSIGNED NOT NULL,
  `faculty_id` INT(10) UNSIGNED NOT NULL,
  `requested_by_user_id` INT(10) UNSIGNED NOT NULL,
  `status` ENUM('pending', 'approved', 'ready_for_pickup', 'rejected') NOT NULL DEFAULT 'pending',
  `purpose` VARCHAR(255) NULL,
  `remarks` TEXT NULL,
  `admin_notes` TEXT NULL,
  `rejection_reason` TEXT NULL,
  `approved_by_user_id` INT(10) UNSIGNED NULL,
  `approved_at` TIMESTAMP NULL DEFAULT NULL,
  `ready_at` TIMESTAMP NULL DEFAULT NULL,
  `pickup_location` VARCHAR(255) NOT NULL DEFAULT 'Research, Monitoring and Evaluation Office (RMEO), Admin Bldg., EVSU Main Campus',
  `director_name` VARCHAR(150) NOT NULL DEFAULT 'Roseanna H. Refuerzo, Ph.D.',
  `director_title` VARCHAR(150) NOT NULL DEFAULT 'Director, Research Monitoring and Evaluation Office',
  `head_of_research_name` VARCHAR(150) NOT NULL DEFAULT 'James Pedrera, M.Sc.',
  `head_of_research_title` VARCHAR(150) NOT NULL DEFAULT 'Head of Research / Research Coordinator',
  `template_file_path` VARCHAR(500) NULL,
  `template_file_name` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_cert_id_unique` (`certificate_id`),
  KEY `idx_cert_publication` (`publication_id`),
  KEY `idx_cert_faculty` (`faculty_id`),
  KEY `idx_cert_requested_by` (`requested_by_user_id`),
  KEY `idx_cert_status` (`status`),
  KEY `idx_cert_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_cert_publication` FOREIGN KEY (`publication_id`) REFERENCES `publications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cert_faculty` FOREIGN KEY (`faculty_id`) REFERENCES `faculty` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cert_user` FOREIGN KEY (`requested_by_user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- System settings for certificate signatories and template defaults
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_value`, `description`) VALUES
  ('certificate_director_name', 'Roseanna H. Refuerzo, Ph.D.', 'Director name on research certificates'),
  ('certificate_director_title', 'Director, Research Monitoring and Evaluation Office', 'Director title on research certificates'),
  ('certificate_head_name', 'James Pedrera, M.Sc.', 'Head of Research / Coordinator name on research certificates'),
  ('certificate_head_title', 'Head of Research / Research Coordinator', 'Head of Research title on research certificates'),
  ('certificate_pickup_location', 'Research, Monitoring and Evaluation Office (RMEO), Admin Bldg., EVSU Main Campus', 'Default pickup location for printed certificates'),
  ('certificate_custom_template_path', '', 'Path to active custom certificate template (.docx or .pdf)'),
  ('certificate_custom_template_name', '', 'Filename of active custom certificate template');
