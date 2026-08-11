-- ============================================================
-- Migration 007: Live Chat Tables
-- ============================================================

-- Conversations (direct 1-on-1 or proposal group)
CREATE TABLE IF NOT EXISTS conversations (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type         ENUM('direct', 'proposal_group') NOT NULL DEFAULT 'direct',
  proposal_id  INT UNSIGNED NULL,               -- FK for proposal group chats
  name         VARCHAR(150) NULL,               -- Optional display name for group chats
  created_by   INT UNSIGNED NOT NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by)  REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_conv_type       (type),
  INDEX idx_conv_proposal   (proposal_id),
  INDEX idx_conv_updated    (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Participants in each conversation
CREATE TABLE IF NOT EXISTS conversation_participants (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT UNSIGNED NOT NULL,
  user_id         INT UNSIGNED NOT NULL,
  last_read_at    TIMESTAMP NULL,              -- Track what messages they've seen
  joined_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  UNIQUE KEY uq_conv_user   (conversation_id, user_id),
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id)         REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_part_user       (user_id),
  INDEX idx_part_conv       (conversation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Messages
CREATE TABLE IF NOT EXISTS messages (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT UNSIGNED NOT NULL,
  sender_id       INT UNSIGNED NOT NULL,
  content         TEXT NOT NULL,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  is_deleted      TINYINT(1) DEFAULT 0,        -- Soft-delete flag

  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id)       REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_msg_conv      (conversation_id, created_at),
  INDEX idx_msg_sender    (sender_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- File attachments linked to messages
CREATE TABLE IF NOT EXISTS message_attachments (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  message_id  INT UNSIGNED NOT NULL,
  file_name   VARCHAR(255) NOT NULL,           -- Original filename
  file_path   VARCHAR(500) NOT NULL,           -- Path relative to uploads/
  file_size   INT UNSIGNED NOT NULL,           -- Size in bytes
  mime_type   VARCHAR(100) NOT NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  INDEX idx_attach_msg (message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
