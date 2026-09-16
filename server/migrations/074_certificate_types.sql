-- 074_certificate_types.sql
--
-- Research certificates come in five kinds, and each certifies a different
-- record:
--
--   published    a publications row
--   completed    a research_proposals row whose status is completed
--   ongoing      a research_proposals row whose status is ongoing
--   ip_products  a tech_transfers row that has reached IP filing
--   cw           a dissemination_records row of type creative_work
--
-- publication_id was NOT NULL because every certificate used to be for a paper.
-- It becomes nullable, and one sibling column per source is added; the service
-- fills exactly the one that matches certificate_type.
--
-- Each kind also has its own Word template. The single template slot is folded
-- into the Published slot, which is what the office had uploaded it for.

ALTER TABLE `research_certificates`
  ADD COLUMN IF NOT EXISTS `certificate_type` VARCHAR(20) NOT NULL DEFAULT 'published'
    COMMENT 'published | completed | ongoing | ip_products | cw' AFTER `certificate_id`,
  MODIFY COLUMN `publication_id` INT(10) UNSIGNED NULL,
  ADD COLUMN IF NOT EXISTS `proposal_id` INT(10) UNSIGNED NULL AFTER `publication_id`,
  ADD COLUMN IF NOT EXISTS `tech_transfer_id` INT(10) UNSIGNED NULL AFTER `proposal_id`,
  ADD COLUMN IF NOT EXISTS `dissemination_id` INT(10) UNSIGNED NULL AFTER `tech_transfer_id`,
  ADD INDEX IF NOT EXISTS `idx_cert_type` (`certificate_type`),
  ADD INDEX IF NOT EXISTS `idx_cert_proposal` (`proposal_id`),
  ADD INDEX IF NOT EXISTS `idx_cert_tech_transfer` (`tech_transfer_id`),
  ADD INDEX IF NOT EXISTS `idx_cert_dissemination` (`dissemination_id`);

ALTER TABLE `research_certificates`
  ADD CONSTRAINT `fk_cert_proposal` FOREIGN KEY (`proposal_id`)
    REFERENCES `research_proposals` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_cert_tech_transfer` FOREIGN KEY (`tech_transfer_id`)
    REFERENCES `tech_transfers` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_cert_dissemination` FOREIGN KEY (`dissemination_id`)
    REFERENCES `dissemination_records` (`id`) ON DELETE CASCADE;

-- Carry the template already in use over to the Published slot.
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_value`, `description`)
SELECT 'certificate_template_published_path', `setting_value`, 'Word template for Published research certificates'
  FROM `system_settings` WHERE `setting_key` = 'certificate_custom_template_path';

INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_value`, `description`)
SELECT 'certificate_template_published_name', `setting_value`, 'File name of the Published certificate template'
  FROM `system_settings` WHERE `setting_key` = 'certificate_custom_template_name';

INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_value`, `description`) VALUES
  ('certificate_template_published_path',   '', 'Word template for Published research certificates'),
  ('certificate_template_published_name',   '', 'File name of the Published certificate template'),
  ('certificate_template_completed_path',   '', 'Word template for Completed research certificates'),
  ('certificate_template_completed_name',   '', 'File name of the Completed certificate template'),
  ('certificate_template_ongoing_path',     '', 'Word template for On-Going research certificates'),
  ('certificate_template_ongoing_name',     '', 'File name of the On-Going certificate template'),
  ('certificate_template_ip_products_path', '', 'Word template for IP Products certificates'),
  ('certificate_template_ip_products_name', '', 'File name of the IP Products certificate template'),
  ('certificate_template_cw_path',          '', 'Word template for Creative Work certificates'),
  ('certificate_template_cw_name',          '', 'File name of the Creative Work certificate template');

DELETE FROM `system_settings`
 WHERE `setting_key` IN ('certificate_custom_template_path', 'certificate_custom_template_name');
