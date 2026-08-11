-- Migration 009 - Password reset tokens table (H-2)
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED     NOT NULL,
  token_hash CHAR(64)         NOT NULL COMMENT 'SHA-256 of the raw token',
  expires_at DATETIME         NOT NULL,
  used_at    DATETIME         NULL,
  created_at DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_token_hash (token_hash),
  INDEX idx_prt_user (user_id),
  INDEX idx_prt_expires (expires_at),
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Cleanup: purge expired/used tokens older than 48 h
DROP EVENT IF EXISTS purge_expired_reset_tokens;
CREATE EVENT purge_expired_reset_tokens
  ON SCHEDULE EVERY 1 DAY
  STARTS CURRENT_TIMESTAMP
  DO
    DELETE FROM password_reset_tokens
    WHERE expires_at < DATE_SUB(NOW(), INTERVAL 48 HOUR);
