-- 013_submission_workflow.sql
-- Introduces the real Call-for-Proposals workflow: Proposals vs Complete Papers,
-- tracked by quarter, each following its own review track (Research Hearing for
-- proposals, In-House Review for complete papers). `status` keeps its existing
-- 8-value meaning untouched (reports/dashboards read it as-is); a new `stage`
-- column carries the finer-grained step and always maps back to exactly one
-- status. Authorship moves from a co-investigator-only list to an ordered
-- Lead/Co-author roster that can be reordered and re-roled at any point.

-- New string columns use VARCHAR, not ENUM — see 011_expand_user_roles.sql:
-- writing a value outside an ENUM's member list silently truncates to ''
-- instead of erroring, so future stages must never need an ALTER to add.
ALTER TABLE research_proposals
  ADD COLUMN submission_type VARCHAR(20)       NOT NULL DEFAULT 'proposal' AFTER instructor_id,
  ADD COLUMN cycle_year      SMALLINT UNSIGNED  NULL     AFTER submission_type,
  ADD COLUMN quarter         TINYINT UNSIGNED   NULL     AFTER cycle_year,
  ADD COLUMN stage           VARCHAR(30)        NOT NULL DEFAULT 'draft' AFTER status;

-- Backfill stage from the existing status. under_review has no track context
-- yet, so resolve it from submission_type (which just defaulted to 'proposal'
-- for every existing row, so every existing under_review row resolves to
-- research_hearing — correct, since complete papers didn't exist before this).
UPDATE research_proposals SET stage = CASE
  WHEN status = 'under_review' AND submission_type = 'complete_paper' THEN 'in_house_review'
  WHEN status = 'under_review' THEN 'research_hearing'
  ELSE status
END;

-- Backfill cycle_year/quarter from existing dates so old rows stay filterable.
UPDATE research_proposals
   SET cycle_year = YEAR(COALESCE(submitted_at, created_at)),
       quarter    = QUARTER(COALESCE(submitted_at, created_at))
 WHERE cycle_year IS NULL;

CREATE INDEX idx_proposals_cycle ON research_proposals (submission_type, cycle_year, quarter);
CREATE INDEX idx_proposals_stage ON research_proposals (stage);

-- Authors table — supersedes co_investigators. Includes the lead author, not
-- just co-authors, so the whole roster can be reordered/re-roled in one place.
-- research_proposals.instructor_id remains the record owner/permission anchor;
-- promoting a different author to 'lead' here does NOT change ownership.
CREATE TABLE IF NOT EXISTS submission_authors (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id   INT UNSIGNED NOT NULL,
  instructor_id INT UNSIGNED NULL,
  name          VARCHAR(150) NOT NULL,
  email         VARCHAR(255) NULL,
  author_role   VARCHAR(10)  NOT NULL DEFAULT 'co',   -- 'lead' | 'co'
  affiliation   VARCHAR(150) NULL,
  sort_order    INT UNSIGNED NOT NULL DEFAULT 0,
  is_external   TINYINT(1)   NOT NULL DEFAULT 0,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_author_per_proposal (proposal_id, instructor_id),
  KEY idx_authors_proposal (proposal_id, sort_order),
  FOREIGN KEY (proposal_id)   REFERENCES research_proposals(id) ON DELETE CASCADE,
  FOREIGN KEY (instructor_id) REFERENCES instructors(id)        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill: lead author from instructor_id, then existing co-investigators.
INSERT INTO submission_authors (proposal_id, instructor_id, name, email, author_role, sort_order, is_external)
SELECT rp.id, rp.instructor_id, CONCAT(i.first_name,' ',i.last_name), u.email, 'lead', 0, 0
  FROM research_proposals rp
  JOIN instructors i ON i.id = rp.instructor_id
  LEFT JOIN users u ON u.id = i.user_id;

INSERT INTO submission_authors (proposal_id, instructor_id, name, email, author_role, sort_order, is_external)
SELECT ci.proposal_id, ci.instructor_id, ci.name, ci.email, 'co', ci.id, ci.is_external
  FROM co_investigators ci
  LEFT JOIN submission_authors sa
    ON sa.proposal_id = ci.proposal_id AND sa.instructor_id <=> ci.instructor_id
 WHERE sa.id IS NULL;

-- co_investigators is left in place, unread, as a rollback path for one release.

-- proposal_documents had no way to distinguish a proposal file from a
-- complete paper, hearing minutes, etc.
ALTER TABLE proposal_documents
  ADD COLUMN doc_type VARCHAR(30) NOT NULL DEFAULT 'attachment' AFTER proposal_id;

-- reviews.decision was a hard ENUM('approve','revise','reject'); widen it the
-- same way users.role was widened in 011, and record which stage each review
-- decision belongs to.
ALTER TABLE reviews
  MODIFY COLUMN decision VARCHAR(20) NOT NULL,
  ADD COLUMN stage VARCHAR(30) NULL AFTER decision;
UPDATE reviews SET stage = 'submitted' WHERE stage IS NULL;
