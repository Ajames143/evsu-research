-- 023_transfer_director_to_refuerzo.sql
-- Transfers the Director role from the generic `director@evsu.edu.ph` seed
-- account to Rose Anna Refuerzo (roseanna.refuerzo@evsu.edu.ph), roster #50.
--
-- The Director role grants: access to /api/reports (routes/reports.js),
-- the Reports page (client App.jsx), inclusion in the admin/coordinator/
-- director notification fan-out (services/notificationService.js), and the
-- live monitoring socket room (services/socketHandlers.js).
--
-- Promote BEFORE retiring so the system is never left with zero directors.
--
-- Rose Anna keeps her `faculty` record, so she remains part of the 50-person
-- faculty roster and the presenter_names dropdown — routes/faculty.js lists
-- from the faculty table and does not filter on users.role.
--
-- The outgoing account is soft-retired rather than DELETEd, matching the
-- app's own delete endpoint (routes/users.js sets deleted_at) and migration
-- 022. It holds 3 notifications; a hard DELETE would destroy them. Both
-- flags are set because login checks `is_active = 1 AND deleted_at IS NULL`
-- while the chat user-picker checks is_active alone.
--
-- Both statements are guarded so re-running is a no-op.

-- 1. Grant director authority to Rose Anna Refuerzo.
UPDATE users
SET role       = 'director',
    updated_at = NOW()
WHERE email = 'roseanna.refuerzo@evsu.edu.ph'
  AND deleted_at IS NULL
  AND role <> 'director';

-- 2. Retire the outgoing generic director account.
UPDATE users
SET deleted_at = COALESCE(deleted_at, NOW()),
    is_active  = 0,
    updated_at = NOW()
WHERE email = 'director@evsu.edu.ph'
  AND role = 'director';
