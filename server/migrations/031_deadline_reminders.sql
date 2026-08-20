-- 031_deadline_reminders.sql
-- Support for the daily reminder job (server/services/reminderService.js).
--
-- updated_at moves on any write to research_proposals (e.g. progress_percent
-- bumps), so it can't answer "how long has this proposal sat in its current
-- stage" — stage_changed_at is a dedicated column touched only where `stage`
-- itself is set (reviews.js, proposals.js PATCH /:id/status).
ALTER TABLE research_proposals
  ADD COLUMN stage_changed_at TIMESTAMP NULL AFTER stage;

UPDATE research_proposals SET stage_changed_at = updated_at WHERE stage_changed_at IS NULL;

-- Dedupe log so the daily job never sends the same reminder twice on the
-- same day (e.g. if it's re-run manually via POST /api/reminders/run).
CREATE TABLE IF NOT EXISTS reminder_log (
  id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reminder_type  VARCHAR(40) NOT NULL,  -- milestone_upcoming | milestone_overdue | ethics_pending | stage_stalled
  entity_type    VARCHAR(30) NOT NULL,  -- milestone | proposal
  entity_id      INT UNSIGNED NOT NULL,
  reminder_date  DATE NOT NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  UNIQUE KEY uq_reminder (reminder_type, entity_type, entity_id, reminder_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
