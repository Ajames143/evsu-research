-- 038_drop_call_submission_link.sql
-- Retire call_schedules.submission_link.
--
-- 037 stored the Google Form URL from the circulated call table so the page
-- could link out to it. That link is gone from the UI: submissions now run
-- through the system's own form (client/src/pages/proposals/ProposalCreate.jsx)
-- for every window, which is also what makes the deadline enforceable — an
-- entry filed on forms.gle is invisible to server/utils/callWindow.js.
--
-- Keeping the column would leave a field nothing writes and nothing reads.
-- The two seeded URLs stay recorded in 037's INSERT if they are ever needed.

ALTER TABLE call_schedules DROP COLUMN submission_link;
