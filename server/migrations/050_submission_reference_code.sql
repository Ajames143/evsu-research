-- ============================================================
-- Migration 050: Human-readable reference code per submission
-- ============================================================
-- Until now a Proposal or Complete Paper could only be cited by its
-- auto-increment `id`, which says nothing about which track or call cycle it
-- belongs to. The Monitoring & Evaluation view, printed hearing packets and
-- RMEO correspondence all need an identifier a person can read aloud:
--
--   PROP-2026-Q1-0042   proposal,       2026 cycle, Q1, 42nd of that cycle
--   CP-2026-Q3-0007     complete paper, 2026 cycle, Q3, 7th of that cycle
--
-- The sequence restarts per (track, cycle_year, quarter) so a cycle's numbering
-- is self-contained. The column stays NULL for drafts: cycle_year/quarter are
-- only guaranteed at the submit gate (routes/proposals.js findMissingForSubmission),
-- and a code minted before the cycle is known would encode the wrong one.
--
-- Written idempotently (IF NOT EXISTS + a NULL-only backfill) because MySQL DDL
-- is not transactional and a part-applied run must be repeatable.
-- ============================================================

ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS reference_code VARCHAR(24) NULL AFTER id;

-- Backfill every existing row. Rows predating the call-schedule work may have
-- no cycle_year/quarter, so their creation date stands in — that keeps the code
-- unique and roughly truthful rather than leaving historic records uncitable.
UPDATE research_proposals rp
  JOIN (
    SELECT id,
           CONCAT(
             CASE WHEN submission_type = 'complete_paper' THEN 'CP' ELSE 'PROP' END,
             '-', COALESCE(cycle_year, YEAR(created_at)),
             '-Q', COALESCE(quarter, QUARTER(created_at)),
             '-', LPAD(ROW_NUMBER() OVER (
                    PARTITION BY submission_type,
                                 COALESCE(cycle_year, YEAR(created_at)),
                                 COALESCE(quarter, QUARTER(created_at))
                    ORDER BY id
                  ), 4, '0')
           ) AS code
      FROM research_proposals
  ) g ON g.id = rp.id
   SET rp.reference_code = g.code
 WHERE rp.reference_code IS NULL;

-- UNIQUE, not just indexed: two submissions sharing a reference code would make
-- every citation of it ambiguous. NULLs are exempt from a MySQL unique key, so
-- unnumbered drafts coexist freely.
CREATE UNIQUE INDEX IF NOT EXISTS uq_proposals_reference ON research_proposals(reference_code);
