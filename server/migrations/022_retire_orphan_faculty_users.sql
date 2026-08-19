-- 022_retire_orphan_faculty_users.sql
-- Retires 7 leftover demo/seed accounts with role='faculty' that have no
-- corresponding `faculty` record, so they are not part of the real 50-person
-- roster but were still counted in User Management and could still sign in.
--
-- Note `abines.aljon@evsu.edu.ph` is a reversed-name duplicate of the real
-- roster member Aljon Abines, whose correct account is aljon.abines@evsu.edu.ph.
--
-- Soft-retire rather than DELETE: these accounts hold chat participation,
-- sent messages and notifications (verified — none own proposals or reviews),
-- so removing the rows would destroy conversation history. Setting both flags
-- covers every gate: login and password reset check `is_active = 1 AND
-- deleted_at IS NULL`, the users list filters on deleted_at, and the chat
-- user-picker (routes/chat.js) filters on is_active alone.
--
-- COALESCE keeps the original timestamp for the two already soft-deleted
-- (carlos.mendoza, elena.cruz) and makes re-running a no-op.

UPDATE users
SET deleted_at = COALESCE(deleted_at, NOW()),
    is_active  = 0,
    updated_at = NOW()
WHERE role = 'faculty'
  AND email IN (
    'maria.santos@evsu.edu.ph',
    'juan.delacruz@evsu.edu.ph',
    'pedro.garcia@evsu.edu.ph',
    'lucia.tan@evsu.edu.ph',
    'carlos.mendoza@evsu.edu.ph',
    'elena.cruz@evsu.edu.ph',
    'abines.aljon@evsu.edu.ph'
  )
  AND id NOT IN (SELECT user_id FROM faculty WHERE user_id IS NOT NULL);
