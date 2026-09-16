-- 075_review_panel_members.sql
--
-- Panel membership: which reviewers sit for which research cluster, and on
-- which review track.
--
-- Until now the reviewer pool was "any office role, plus mentor faculty"
-- (reviewRepository.findAssignableReviewers) with no notion of the cluster a
-- reviewer covers or the track they sit on. A chair could seat an Education
-- cluster paper with a panel holding no Education reviewer at all and nothing
-- in the system would notice.
--
-- `track` is the membership-side name for the two stages a panel actually
-- sits at:
--   'in_house' -> stage in_house_review  (complete papers)
--   'hearing'  -> stage research_hearing (proposals)
-- The chair never picks one; it follows from the submission type. A reviewer
-- who serves both tracks in a cluster simply has two rows, and that pair is
-- exactly what "belongs to both" is confirmed against.
--
-- cluster_option_id points at the form_options catalogue (044) rather than a
-- free-text cluster, so a reviewer can only be filed under a cluster the
-- submission form actually offers. Matching a reviewer to a proposal is done
-- on the option's *label*, not its id, because 054 duplicated the cluster list
-- per form_type — the same cluster therefore has one row per form.

CREATE TABLE IF NOT EXISTS `panel_members` (
  `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT(10) UNSIGNED NOT NULL,
  `cluster_option_id` INT(10) UNSIGNED NOT NULL,
  `track` ENUM('in_house', 'hearing') NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_panel_member_unique` (`user_id`, `cluster_option_id`, `track`),
  KEY `idx_panel_member_user` (`user_id`),
  KEY `idx_panel_member_cluster` (`cluster_option_id`),
  CONSTRAINT `fk_panel_member_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_panel_member_cluster` FOREIGN KEY (`cluster_option_id`) REFERENCES `form_options` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
