-- 025_transfer_coordinator_to_pedrera_negros.sql
-- Transfers the Research Coordinator role from the two generic seed accounts
-- (roberto.lim@evsu.edu.ph #4, ana.reyes@evsu.edu.ph #5) to two real roster
-- members: James Pedrera (james.pedrera@evsu.edu.ph, user #43, faculty #51)
-- and Jeffrey Negros (jeffrey.negros@evsu.edu.ph, user #41, faculty #49).
--
-- The coordinator role grants: the Reviews queue (/api/reviews, routes/
-- reviews.js is coordinator/admin only), proposal status transitions and
-- deletion (routes/proposals.js PATCH /:id/status and DELETE /:id), category
-- management (routes/categories.js), author/publication management (routes/
-- authors.js, routes/publications.js), adding participants to group chats
-- (routes/chat.js), /api/reports (routes/reports.js), inclusion in the
-- new-submission reviewer fan-out (services/notificationService.js queries
-- role IN ('admin','coordinator','director')), and the live monitoring socket
-- room (services/socketHandlers.js).
--
-- These two are the ONLY coordinators, so promote BEFORE retiring or the
-- review queue is momentarily left with no coordinator. No code hardcodes
-- either outgoing address, so nothing breaks once they are gone.
--
-- James and Jeffrey keep their `faculty` records, so they remain part of the
-- 50-person roster and the presenter_names dropdown — routes/faculty.js lists
-- from the faculty table and does not filter on users.role. This mirrors
-- migrations 023 (director) and 024 (admin).
--
-- The outgoing accounts are soft-retired rather than DELETEd, matching the
-- app's own delete endpoint (routes/users.js sets deleted_at) and migrations
-- 022/023/024. Every FK pointing at users is ON DELETE CASCADE, so a hard
-- DELETE of #4 and #5 would silently destroy 5 reviews, 9 notifications,
-- 2 sent chat_messages and the 2 conversations they created — taking the
-- messages other users wrote in those conversations along with them. Both
-- flags are set because login checks `is_active = 1 AND deleted_at IS NULL`
-- while the chat user-picker (routes/chat.js) checks is_active alone.
--
-- NOTE: neither #41 nor #43 has ever signed in (last_login IS NULL). If the
-- seeded password is not known, use the password-reset flow (migration 009)
-- to set a real one — this migration deliberately does not touch `password`.
--
-- Both statements are guarded so re-running is a no-op.

-- 1. Grant coordinator authority to James Pedrera and Jeffrey Negros.
UPDATE users
SET role       = 'coordinator',
    updated_at = NOW()
WHERE email IN ('james.pedrera@evsu.edu.ph', 'jeffrey.negros@evsu.edu.ph')
  AND deleted_at IS NULL
  AND role <> 'coordinator';

-- 2. Retire the outgoing generic coordinator accounts.
UPDATE users
SET deleted_at = COALESCE(deleted_at, NOW()),
    is_active  = 0,
    updated_at = NOW()
WHERE email IN ('roberto.lim@evsu.edu.ph', 'ana.reyes@evsu.edu.ph')
  AND role = 'coordinator';
