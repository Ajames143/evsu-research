-- ============================================================
-- Migration 019: Make audit_log append-only
-- ============================================================
-- Creates audit_log if it doesn't already exist (the _migrations table
-- shows 002 as applied, but audit_log is absent on this environment because
-- 002 was seeded into _migrations without actually running its SQL).
--
-- Adds BEFORE UPDATE and BEFORE DELETE triggers that raise SQLSTATE '45000'
-- so any modification attempt hard-errors regardless of which credential
-- makes the change.
--
-- Single-statement trigger body (no BEGIN...END) is required when sending
-- through mysql2 with multipleStatements:true — the driver uses ';' as the
-- statement separator and would split a multi-statement body incorrectly.
--
-- FULL PRIVILEGE HARDENING (run once by DBA, outside migrate.js):
-- ============================================================
--   CREATE USER 'rmeims_app'@'127.0.0.1' IDENTIFIED BY '<strong-password>';
--   GRANT SELECT, INSERT, UPDATE, DELETE ON EVSU_RMEIMS_DB.* TO 'rmeims_app'@'127.0.0.1';
--   REVOKE UPDATE, DELETE ON EVSU_RMEIMS_DB.audit_log FROM 'rmeims_app'@'127.0.0.1';
--   FLUSH PRIVILEGES;
-- Then update server/.env: DB_USER=rmeims_app  DB_PASSWORD=<strong-password>
--
-- This step is easy to forget since the triggers above already block writes
-- without it. server/config/db.js checks on every startup (non-fatal) and
-- logs a warning if the REVOKE hasn't been applied.
-- ============================================================

CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED,
  action     VARCHAR(50)  NOT NULL COMMENT 'e.g. create, update, delete, login, status_change',
  entity     VARCHAR(50)  NOT NULL COMMENT 'e.g. proposal, review, user, instructor',
  entity_id  INT UNSIGNED          COMMENT 'ID of the affected entity',
  old_values JSON                  COMMENT 'Previous state (for updates)',
  new_values JSON                  COMMENT 'New state (for creates/updates)',
  ip_address VARCHAR(45)           COMMENT 'Client IP address',
  user_agent VARCHAR(500)          COMMENT 'Client User-Agent header',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_audit_user    (user_id),
  INDEX idx_audit_entity  (entity, entity_id),
  INDEX idx_audit_action  (action),
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TRIGGER IF EXISTS trg_audit_log_no_update;

CREATE TRIGGER trg_audit_log_no_update
  BEFORE UPDATE ON audit_log
  FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_log is append-only: UPDATE is not permitted.';

DROP TRIGGER IF EXISTS trg_audit_log_no_delete;

CREATE TRIGGER trg_audit_log_no_delete
  BEFORE DELETE ON audit_log
  FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_log is append-only: DELETE is not permitted.';
