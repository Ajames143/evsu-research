ALTER TABLE users
  ADD COLUMN IF NOT EXISTS employment_status ENUM('Permanent', 'Temporary') NULL AFTER position;
