-- ============================================================
-- Migration 004: Add system_settings table
-- Key-value store for runtime configuration.
-- ============================================================

CREATE TABLE IF NOT EXISTS system_settings (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  setting_key   VARCHAR(100) NOT NULL UNIQUE,
  setting_value TEXT,
  description   VARCHAR(255),
  updated_by    INT UNSIGNED,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Default settings
INSERT IGNORE INTO system_settings (setting_key, setting_value, description) VALUES
  ('system_name',       'EVSU Research Portal',           'Display name of the system'),
  ('max_upload_size_mb', '10',                            'Maximum file upload size in MB'),
  ('email_notifications', 'false',                        'Enable email notifications'),
  ('maintenance_mode',   'false',                         'Enable maintenance mode'),
  ('default_user_role',  'instructor',                    'Default role for new registrations');
