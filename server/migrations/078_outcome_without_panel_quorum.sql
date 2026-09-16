-- ============================================================
-- 078: record hearing / in-house review outcomes without a panel quorum
-- ============================================================
-- RMEIMS Version 1 runs the research hearing and the in-house review outside
-- the system: evaluators are invited and score on paper, and ORME only records
-- the official result. The panel and score-sheet screens are hidden in the
-- client (client/src/config/features.js), so no score sheet can ever be filed,
-- and the default quorum of 2 would block every decision.
--
-- Setting the minimum to 0 turns the quorum check off in reviewService and
-- proposalService. Nothing is dropped: set it back to 2 and re-enable
-- FEATURES.evaluatorScoring to restore scored panels.
INSERT INTO system_settings (setting_key, setting_value, description)
VALUES ('review_min_reviewers', '0', 'Minimum submitted reviews before a panel decision may be recorded')
ON DUPLICATE KEY UPDATE setting_value = '0';
