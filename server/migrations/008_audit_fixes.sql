-- Migration 008 - Audit fixes
-- 1. user_notification_prefs  (H-3: make notification preferences persistent)
-- 2. FK constraints for chat tables  (M-3: data integrity)
-- 3. login_attempts index + event cleanup  (M-4: prevent unbounded table growth)

CREATE TABLE IF NOT EXISTS user_notification_prefs (
  user_id             INT UNSIGNED NOT NULL,
  proposal_updates    TINYINT(1)   NOT NULL DEFAULT 1,
  progress_reminders  TINYINT(1)   NOT NULL DEFAULT 1,
  announcements       TINYINT(1)   NOT NULL DEFAULT 1,
  updated_at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_notif_prefs_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill/cleanup: purge orphaned rows that would violate the FK constraints
-- being added below (tables 007 created without FKs, so bad rows may exist).
DELETE ma FROM message_attachments ma
  LEFT JOIN messages m ON m.id = ma.message_id
  WHERE m.id IS NULL;

DELETE m FROM messages m
  LEFT JOIN conversations c ON c.id = m.conversation_id
  WHERE c.id IS NULL;

DELETE m FROM messages m
  LEFT JOIN users u ON u.id = m.sender_id
  WHERE u.id IS NULL;

DELETE cp FROM conversation_participants cp
  LEFT JOIN conversations c ON c.id = cp.conversation_id
  WHERE c.id IS NULL;

DELETE cp FROM conversation_participants cp
  LEFT JOIN users u ON u.id = cp.user_id
  WHERE u.id IS NULL;

ALTER TABLE messages
  ADD CONSTRAINT fk_messages_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE messages
  ADD CONSTRAINT fk_messages_sender
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE;

ALTER TABLE message_attachments
  ADD CONSTRAINT fk_attachments_message
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE;

ALTER TABLE conversation_participants
  ADD CONSTRAINT fk_cp_conversation
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE conversation_participants
  ADD CONSTRAINT fk_cp_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_login_attempts_email_created
  ON login_attempts(email, created_at);

DROP EVENT IF EXISTS purge_old_login_attempts;
CREATE EVENT purge_old_login_attempts
  ON SCHEDULE EVERY 1 DAY
  STARTS CURRENT_TIMESTAMP
  DO
    DELETE FROM login_attempts
    WHERE created_at < DATE_SUB(NOW(), INTERVAL 30 DAY);
