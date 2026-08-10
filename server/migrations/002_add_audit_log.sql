-- ============================================================
-- Migration 002: Add audit_log table
-- Tracks all significant actions for compliance and debugging.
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
