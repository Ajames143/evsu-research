/**
 * Migration 018: Idempotent guard for 008's FK constraints
 *
 * Migration 008 added five FOREIGN KEY constraints without existence guards.
 * Re-running 008 (e.g. after wiping _migrations for disaster recovery) would
 * error on duplicate constraint names.
 *
 * MariaDB 10.4 does not support ADD CONSTRAINT IF NOT EXISTS for FK
 * constraints (added in 10.5), so we check INFORMATION_SCHEMA first and
 * skip any constraint that already exists.
 */

'use strict';

const FK_DEFS = [
  {
    table:      'messages',
    constraint: 'fk_messages_conversation',
    ddl: 'ALTER TABLE messages ADD CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE',
  },
  {
    table:      'messages',
    constraint: 'fk_messages_sender',
    ddl: 'ALTER TABLE messages ADD CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE',
  },
  {
    table:      'message_attachments',
    constraint: 'fk_attachments_message',
    ddl: 'ALTER TABLE message_attachments ADD CONSTRAINT fk_attachments_message FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE',
  },
  {
    table:      'conversation_participants',
    constraint: 'fk_cp_conversation',
    ddl: 'ALTER TABLE conversation_participants ADD CONSTRAINT fk_cp_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE',
  },
  {
    table:      'conversation_participants',
    constraint: 'fk_cp_user',
    ddl: 'ALTER TABLE conversation_participants ADD CONSTRAINT fk_cp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE',
  },
];

async function run(conn) {
  const [[{ db }]] = await conn.query('SELECT DATABASE() AS db');

  for (const fk of FK_DEFS) {
    const [[existing]] = await conn.query(
      `SELECT CONSTRAINT_NAME
         FROM information_schema.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA    = ?
          AND TABLE_NAME      = ?
          AND CONSTRAINT_NAME = ?
        LIMIT 1`,
      [db, fk.table, fk.constraint]
    );

    if (existing) {
      console.log(`    ↩  ${fk.constraint} already exists — skipped`);
    } else {
      await conn.query(fk.ddl);
      console.log(`    ✔  ${fk.constraint} added`);
    }
  }
}

module.exports = { run };
