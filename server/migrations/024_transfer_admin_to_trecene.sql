-- 024_transfer_admin_to_trecene.sql
-- Transfers the Administrator role from the generic `admin@evsu.edu.ph` seed
-- account (user #3) to Jasten Kenneth Treceñe
-- (jastenkenneth.trecene@evsu.edu.ph, user #46, faculty record #54).
--
-- The admin role is the only one granted the global permission wildcard
-- (PERMISSIONS.admin = ['*'] in client/src/utils/constants.js), so it clears
-- every `can()` check in hooks/usePermissions.js. It also grants: access to
-- /api/reports (routes/reports.js), inclusion in the new-submission reviewer
-- fan-out (services/notificationService.js queries role IN
-- ('admin','coordinator','director')), and the live monitoring socket room
-- (services/socketHandlers.js).
--
-- `admin@evsu.edu.ph` is the ONLY admin account, so promote BEFORE retiring
-- or the system is momentarily left with zero administrators. No code
-- hardcodes the admin@evsu.edu.ph address, so nothing breaks once it is gone.
--
-- Jasten keeps his `faculty` record, so he remains part of the 50-person
-- roster and the presenter_names dropdown — routes/faculty.js lists from the
-- faculty table and does not filter on users.role. This mirrors migration 023
-- (Rose Anna Refuerzo / director).
--
-- The outgoing account is soft-retired rather than DELETEd, matching the app's
-- own delete endpoint (routes/users.js sets deleted_at) and migrations 022/023.
-- This matters more here than usual: every FK pointing at users is ON DELETE
-- CASCADE, so a hard DELETE of user #3 would silently destroy 3 reviews,
-- 3 notifications, 2 received chat_messages, and all 6 conversations it
-- created — taking the messages other users wrote in them along with it.
-- Both flags are set because login checks `is_active = 1 AND deleted_at IS
-- NULL` while the chat user-picker (routes/chat.js) checks is_active alone.
--
-- NOTE: user #46 has never signed in (last_login IS NULL). If the seeded
-- password is not known, use the password-reset flow (migration 009) to set
-- a real one — this migration deliberately does not touch the password column.
--
-- Both statements are guarded so re-running is a no-op.

-- 1. Grant administrator authority to Jasten Kenneth Treceñe.
UPDATE users
SET role       = 'admin',
    updated_at = NOW()
WHERE email = 'jastenkenneth.trecene@evsu.edu.ph'
  AND deleted_at IS NULL
  AND role <> 'admin';

-- 2. Retire the outgoing generic admin account.
UPDATE users
SET deleted_at = COALESCE(deleted_at, NOW()),
    is_active  = 0,
    updated_at = NOW()
WHERE email = 'admin@evsu.edu.ph'
  AND role = 'admin';
