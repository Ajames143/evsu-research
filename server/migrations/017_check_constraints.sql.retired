-- ============================================================
-- Migration 017: Add CHECK constraints for role / stage / decision
-- ============================================================
-- Migrations 011 and 013 widened several ENUM columns to VARCHAR to allow
-- future values without schema drift. The trade-off is that any string can
-- now be inserted. These CHECK constraints restore the validation layer that
-- ENUMs used to provide, at the DB level rather than the application level.
--
-- Requires MySQL 8.0.16+ (XAMPP ships MySQL 8.x). CHECK constraints are
-- enforced by default; NO keyword needed.
-- ============================================================

-- users.role
ALTER TABLE users
  ADD CONSTRAINT chk_users_role
    CHECK (role IN ('admin','coordinator','faculty','staff','director'));

-- research_proposals.status
-- (was already VARCHAR from schema creation; was never ENUM-constrained
--  after 011 removed the implicit ENUM boundary)
ALTER TABLE research_proposals
  ADD CONSTRAINT chk_proposals_status
    CHECK (status IN ('draft','submitted','under_review','revision',
                      'approved','ongoing','completed','rejected'));

-- research_proposals.stage (introduced in 013)
ALTER TABLE research_proposals
  ADD CONSTRAINT chk_proposals_stage
    CHECK (stage IN ('draft','submitted','research_hearing','in_house_review',
                     'revision','approved','ongoing','completed','rejected'));

-- reviews.decision (widened from ENUM in 013)
ALTER TABLE reviews
  ADD CONSTRAINT chk_reviews_decision
    CHECK (decision IN ('approve','revise','reject','completed'));

-- submission_authors.author_role (was always VARCHAR; no ENUM guard existed)
ALTER TABLE submission_authors
  ADD CONSTRAINT chk_authors_role
    CHECK (author_role IN ('lead','co'));
