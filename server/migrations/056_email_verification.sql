-- ── 056: Email verification for self-registered faculty ──────────────────────
-- Accounts created via self-registration start inactive (is_active = 0).
-- They are activated only after the owner clicks the link sent to their inbox.

-- 1. Dedicated table for one-time verification tokens (separate from password
--    reset tokens — different TTL, different purpose, cleaner audit trail).
CREATE TABLE IF NOT EXISTS email_verifications (
  id         INT UNSIGNED     AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED     NOT NULL,
  token_hash CHAR(64)         NOT NULL COMMENT 'SHA-256 hex of the raw token',
  expires_at DATETIME         NOT NULL,
  used_at    DATETIME         DEFAULT NULL,
  created_at DATETIME         DEFAULT NOW(),
  UNIQUE KEY uq_ev_token (token_hash),
  KEY        idx_ev_user  (user_id),
  CONSTRAINT fk_ev_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. New self-registered accounts must be verified before they can log in.
--    Existing accounts (seeded by admins) are untouched — they remain active.
ALTER TABLE users
  MODIFY COLUMN is_active TINYINT(1) NOT NULL DEFAULT 0
    COMMENT '0 = pending email verification, 1 = active';
