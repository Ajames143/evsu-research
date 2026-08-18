-- 011_expand_user_roles.sql
-- Expands roles beyond admin/coordinator/instructor to match the institution's
-- actual structure: Faculty (was "instructor"), Admin (position: Head/RMEO),
-- Research Coordinator, Staff, Director. Mentors are Faculty flagged via
-- instructors.is_mentor rather than a separate role.

-- Widen the column BEFORE writing the new role value: users.role is an
-- ENUM('admin','coordinator','instructor') here, and assigning a value
-- outside the enum's member list silently truncates to '' instead of
-- erroring, so the rename must happen only after the column can hold it.
ALTER TABLE users
  MODIFY COLUMN role VARCHAR(20) NOT NULL;

UPDATE users SET role = 'faculty' WHERE role = 'instructor';

ALTER TABLE users
  ADD COLUMN position VARCHAR(20) NULL AFTER role;

ALTER TABLE instructors
  ADD COLUMN is_mentor TINYINT(1) NOT NULL DEFAULT 0 AFTER last_name;

-- system_settings is tracked as applied (004) but is missing on some
-- environments (pre-existing drift) — recreate defensively so this
-- migration doesn't depend on that table already existing.
CREATE TABLE IF NOT EXISTS system_settings (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  setting_key   VARCHAR(100) NOT NULL UNIQUE,
  setting_value TEXT,
  description   VARCHAR(255),
  updated_by    INT UNSIGNED,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO system_settings (setting_key, setting_value, description) VALUES
  ('system_name',       'EVSU Research Portal',           'Display name of the system'),
  ('max_upload_size_mb', '10',                            'Maximum file upload size in MB'),
  ('email_notifications', 'false',                        'Enable email notifications'),
  ('maintenance_mode',   'false',                         'Enable maintenance mode'),
  ('default_user_role',  'instructor',                    'Default role for new registrations');

UPDATE system_settings
  SET setting_value = 'faculty'
  WHERE setting_key = 'default_user_role' AND setting_value = 'instructor';
