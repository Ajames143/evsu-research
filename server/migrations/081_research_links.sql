-- ============================================================
-- 081: link a proposal to its complete paper and its publications
-- ============================================================
-- A research project is filed as a proposal, comes back as a complete paper
-- for in-house review, and may end as one or more publications. Nothing tied
-- those rows together, so "completed but never reviewed" and "reviewed but
-- never published" could only be guessed from matching titles.
--
--   research_proposals.parent_proposal_id  a complete paper -> the proposal it completes
--   publications.proposal_id               a publication -> the proposal or complete paper it reports
--
-- Backfill: existing rows are linked only where the same owner has exactly one
-- record with the same title, so no guess is ever written. Everything else
-- stays unlinked for faculty or ORME to link from the research detail page.
-- ============================================================

ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS parent_proposal_id INT UNSIGNED NULL AFTER submission_type,
  ADD INDEX IF NOT EXISTS idx_rp_parent (parent_proposal_id);

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS proposal_id INT UNSIGNED NULL AFTER instructor_id,
  ADD INDEX IF NOT EXISTS idx_publications_proposal (proposal_id);

-- A complete paper -> the one proposal of the same owner and title.
UPDATE research_proposals cp
  JOIN (
    SELECT cp2.id AS paper_id, MIN(p.id) AS proposal_id
      FROM research_proposals cp2
      JOIN research_proposals p
        ON p.instructor_id = cp2.instructor_id AND TRIM(p.title) = TRIM(cp2.title)
       AND p.submission_type = 'proposal' AND p.deleted_at IS NULL
     WHERE cp2.submission_type = 'complete_paper' AND cp2.deleted_at IS NULL
       AND cp2.parent_proposal_id IS NULL
     GROUP BY cp2.id
    HAVING COUNT(*) = 1
  ) m ON m.paper_id = cp.id
   SET cp.parent_proposal_id = m.proposal_id;

-- A publication -> the one complete paper of the same owner and title...
UPDATE publications pub
  JOIN (
    SELECT p2.id AS pub_id, MIN(rp.id) AS research_id
      FROM publications p2
      JOIN research_proposals rp
        ON rp.instructor_id = p2.instructor_id AND TRIM(rp.title) = TRIM(p2.title)
       AND rp.submission_type = 'complete_paper' AND rp.deleted_at IS NULL
     WHERE p2.deleted_at IS NULL AND p2.proposal_id IS NULL
     GROUP BY p2.id
    HAVING COUNT(*) = 1
  ) m ON m.pub_id = pub.id
   SET pub.proposal_id = m.research_id;

-- ...or, failing that, the one proposal.
UPDATE publications pub
  JOIN (
    SELECT p2.id AS pub_id, MIN(rp.id) AS research_id
      FROM publications p2
      JOIN research_proposals rp
        ON rp.instructor_id = p2.instructor_id AND TRIM(rp.title) = TRIM(p2.title)
       AND rp.submission_type = 'proposal' AND rp.deleted_at IS NULL
     WHERE p2.deleted_at IS NULL AND p2.proposal_id IS NULL
     GROUP BY p2.id
    HAVING COUNT(*) = 1
  ) m ON m.pub_id = pub.id
   SET pub.proposal_id = m.research_id;
