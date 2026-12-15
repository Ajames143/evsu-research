-- The M&E Officer may correct an evaluation they recorded for a short time
-- after saving it (server/domain/evaluationFollowUp.js EDIT_WINDOW_HOURS).
-- edited_at marks a corrected evaluation; the audit log keeps the old values.
ALTER TABLE research_evaluations
  ADD COLUMN edited_at DATETIME NULL AFTER evaluated_at;
