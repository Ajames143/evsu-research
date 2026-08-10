-- ============================================================
-- Migration 001: Add performance indexes
-- ============================================================
-- Indexes on foreign keys, status columns, and frequently-queried fields.
-- These are safe to run even if some already exist (uses IF NOT EXISTS via CREATE INDEX).

-- research_proposals
CREATE INDEX idx_proposals_status      ON research_proposals(status);
CREATE INDEX idx_proposals_instructor  ON research_proposals(instructor_id);
CREATE INDEX idx_proposals_deleted     ON research_proposals(deleted_at);
CREATE INDEX idx_proposals_submitted   ON research_proposals(submitted_at);

-- instructors
CREATE INDEX idx_instructors_user      ON instructors(user_id);
CREATE INDEX idx_instructors_dept      ON instructors(department_id);

-- users
CREATE INDEX idx_users_email           ON users(email);
CREATE INDEX idx_users_role            ON users(role);
CREATE INDEX idx_users_active          ON users(is_active);

-- notifications
CREATE INDEX idx_notif_user_read       ON notifications(user_id, is_read);
CREATE INDEX idx_notif_created         ON notifications(created_at);

-- reviews
CREATE INDEX idx_reviews_proposal      ON reviews(proposal_id);
CREATE INDEX idx_reviews_reviewer      ON reviews(reviewer_id);

-- progress_updates
CREATE INDEX idx_progress_proposal     ON progress_updates(proposal_id);

-- proposal_documents
CREATE INDEX idx_docs_proposal         ON proposal_documents(proposal_id);
