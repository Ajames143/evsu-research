-- ============================================================
-- Migration 001: Add performance indexes
-- ============================================================
-- Indexes on foreign keys, status columns, and frequently-queried fields.
-- All statements use CREATE INDEX IF NOT EXISTS (MySQL 8.0+) so this file
-- is safe to re-run if the _migrations table is lost or the SQL is run
-- directly against a schema that already has some of these indexes.

-- research_proposals
CREATE INDEX IF NOT EXISTS idx_proposals_status      ON research_proposals(status);
CREATE INDEX IF NOT EXISTS idx_proposals_instructor  ON research_proposals(instructor_id);
CREATE INDEX IF NOT EXISTS idx_proposals_deleted     ON research_proposals(deleted_at);
CREATE INDEX IF NOT EXISTS idx_proposals_submitted   ON research_proposals(submitted_at);

-- faculty  (was 'instructors' before migration 020 renamed the table)
CREATE INDEX IF NOT EXISTS idx_instructors_user      ON faculty(user_id);
CREATE INDEX IF NOT EXISTS idx_instructors_dept      ON faculty(department_id);

-- users
CREATE INDEX IF NOT EXISTS idx_users_email           ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role            ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_active          ON users(is_active);

-- notifications
CREATE INDEX IF NOT EXISTS idx_notif_user_read       ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notif_created         ON notifications(created_at);

-- reviews
CREATE INDEX IF NOT EXISTS idx_reviews_proposal      ON reviews(proposal_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewer      ON reviews(reviewer_id);

-- progress_updates
CREATE INDEX IF NOT EXISTS idx_progress_proposal     ON progress_updates(proposal_id);

-- proposal_documents
CREATE INDEX IF NOT EXISTS idx_docs_proposal         ON proposal_documents(proposal_id);
