-- ============================================================
-- Migration 034: Session revocation + schema cleanup
-- ============================================================
-- Audit findings A-3 (revoked access persisted for up to 7 days) and A-22
-- (dead tables, duplicate foreign keys).
-- ============================================================

-- ── A-3: session revocation ──────────────────────────────────────────────────
-- Every issued JWT carries the user's token_version. verifyToken compares the
-- claim against this column and rejects the request when they differ, so
-- deactivating, deleting, demoting or password-resetting a user invalidates
-- their existing sessions immediately instead of leaving them valid until the
-- 7-day token expiry.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS token_version INT UNSIGNED NOT NULL DEFAULT 0
  COMMENT 'Bumped to invalidate all outstanding JWTs for this user';

-- ── A-22: drop superseded tables ─────────────────────────────────────────────
-- chat_messages was replaced by conversations/messages/message_attachments in
-- migration 007; co_investigators was replaced by submission_authors in 013.
-- Both are empty and referenced by no code path.
DROP TABLE IF EXISTS chat_messages;
DROP TABLE IF EXISTS co_investigators;

-- ── A-22: remove duplicate foreign keys ──────────────────────────────────────
-- Migration 007 created these relationships twice under different names, so
-- every insert paid for two identical constraint checks.
ALTER TABLE conversation_participants DROP FOREIGN KEY IF EXISTS conversation_participants_ibfk_1;
ALTER TABLE conversation_participants DROP FOREIGN KEY IF EXISTS conversation_participants_ibfk_2;
ALTER TABLE messages                  DROP FOREIGN KEY IF EXISTS messages_ibfk_1;
ALTER TABLE messages                  DROP FOREIGN KEY IF EXISTS messages_ibfk_2;
