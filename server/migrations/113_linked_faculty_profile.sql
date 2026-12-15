-- 113_linked_faculty_profile.sql
-- Ties a login that has no faculty profile of its own to the faculty profile of
-- the same person.
--
-- scripts/split-faculty-account.js gives an administrator who is also a
-- researcher a separate faculty login and moves the faculty profile (and all
-- their research) to it. The admin login was then left with no link to that
-- research, so the "never verify your own record" rule in
-- services/verificationService.js, which compares faculty ids, let the admin
-- login verify the person's own outputs.
--
-- linked_faculty_id records that the login belongs to the person behind that
-- faculty profile. It grants nothing: it is only used to recognise a record as
-- the account holder's own. The faculty login still owns the profile
-- (faculty.user_id); this column never replaces that.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS linked_faculty_id INT(10) UNSIGNED NULL DEFAULT NULL AFTER role;

SET @fk_exists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
     AND CONSTRAINT_NAME = 'fk_users_linked_faculty'
);
SET @ddl := IF(@fk_exists = 0,
  'ALTER TABLE users ADD CONSTRAINT fk_users_linked_faculty FOREIGN KEY (linked_faculty_id) REFERENCES faculty(id) ON DELETE SET NULL',
  'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- The split already made (CLAUDE.md): administrator@evsu.edu.ph is Jasten
-- Kenneth Treceñe's admin login; his research is on his faculty login
-- jastenkenneth.trecene@evsu.edu.ph. A no-op on a database without them.
UPDATE users admin_login
  JOIN users faculty_login ON faculty_login.email = 'jastenkenneth.trecene@evsu.edu.ph'
                          AND faculty_login.deleted_at IS NULL
  JOIN faculty f ON f.user_id = faculty_login.id
   SET admin_login.linked_faculty_id = f.id
 WHERE admin_login.email = 'administrator@evsu.edu.ph'
   AND admin_login.linked_faculty_id IS NULL;
