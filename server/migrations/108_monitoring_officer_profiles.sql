-- The M&E Officer (role monitoring_viewer) had nowhere to keep a name: names
-- live on faculty, external_reviewer_profiles and ethics_reviewer_profiles, so
-- the officer showed up as an email address everywhere. Same shape as the
-- ethics reviewer profile (migration 098).
CREATE TABLE IF NOT EXISTS monitoring_officer_profiles (
  user_id       INT(10) UNSIGNED NOT NULL,
  first_name    VARCHAR(100) NOT NULL,
  last_name     VARCHAR(100) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_monitoring_officer_profile_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
