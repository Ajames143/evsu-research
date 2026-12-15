-- Evaluation follow-up loop (server/domain/evaluationFollowUp.js).
-- A "Needs follow-up" or "Non-compliant" evaluation now carries a due date;
-- the researcher answers it and the M&E Officer marks it resolved.
-- Existing evaluations keep NULLs: flagged ones become open follow-ups with
-- no due date.
ALTER TABLE research_evaluations
  ADD COLUMN follow_up_due    DATE          NULL AFTER findings,
  ADD COLUMN faculty_response TEXT          NULL AFTER follow_up_due,
  ADD COLUMN responded_at     DATETIME      NULL AFTER faculty_response,
  ADD COLUMN responded_by     INT UNSIGNED  NULL AFTER responded_at,
  ADD COLUMN resolution_note  TEXT          NULL AFTER responded_by,
  ADD COLUMN resolved_at      DATETIME      NULL AFTER resolution_note,
  ADD COLUMN resolved_by      INT UNSIGNED  NULL AFTER resolved_at,
  ADD CONSTRAINT fk_research_evaluation_responder FOREIGN KEY (responded_by) REFERENCES users(id),
  ADD CONSTRAINT fk_research_evaluation_resolver  FOREIGN KEY (resolved_by)  REFERENCES users(id);
