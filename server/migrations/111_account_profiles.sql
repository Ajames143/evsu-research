-- Accounts with no faculty row (the ORME admin login, ORME staff, an
-- executive) had nowhere to keep a name or photo: names live on faculty and
-- the reviewer/officer profile tables, so My Profile showed an empty faculty
-- form whose save failed. This holds the name and photo for those accounts.
-- Names are nullable so a photo can be saved before a name is.
CREATE TABLE IF NOT EXISTS account_profiles (
  user_id       INT(10) UNSIGNED NOT NULL,
  first_name    VARCHAR(100) NULL,
  last_name     VARCHAR(100) NULL,
  photo         VARCHAR(255) NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_account_profile_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
