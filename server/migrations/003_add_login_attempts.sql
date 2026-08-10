-- ============================================================
-- Migration 003: Add login_attempts table
-- Supports account lockout after repeated failed logins.
-- ============================================================

CREATE TABLE IF NOT EXISTS login_attempts (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email      VARCHAR(255) NOT NULL,
  ip_address VARCHAR(45)  NOT NULL,
  success    TINYINT(1)   DEFAULT 0,
  created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_attempts_email (email, created_at),
  INDEX idx_attempts_ip    (ip_address, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
