-- 055_call_schedule_scheduled_send.sql
-- Lets a manager prepare a call_schedules window ahead of time and have its
-- announcement (client/src/pages/CallForProposals.jsx ScheduleModal, the one
-- form shared by both Call for Proposals and Complete Papers) go out
-- automatically at a future date/time, instead of only ever firing the
-- instant the row is saved as published (server/services/callScheduleService.js
-- announce()).
--
-- scheduled_send_at NULL keeps today's behavior (send immediately on publish).
-- sent_at is the idempotency guard the scheduled-send cron checks against —
-- no separate log table needed, unlike reminder_log, because there is exactly
-- one send per row per scheduled time.

ALTER TABLE call_schedules
  ADD COLUMN scheduled_send_at DATETIME NULL AFTER is_published,
  ADD COLUMN sent_at           DATETIME NULL AFTER scheduled_send_at;
