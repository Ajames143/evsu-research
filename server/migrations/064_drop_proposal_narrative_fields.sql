-- 064_drop_proposal_narrative_fields.sql
-- Retire research_proposals.abstract / objectives / methodology / expected_output.
--
-- None of these are asked for anywhere any more. The EVSU proposal and
-- In-House Review forms never collected abstract, objectives or methodology
-- (the create form dropped them long ago, which is why the service wrote ''
-- into the NOT NULL columns), and "Expected Output" was an edit-form-only
-- textarea that no detail view, export or report ever read back. With the four
-- textareas removed from client/src/pages/proposals/ProposalEdit.jsx, and the
-- columns removed from the create INSERT and the update SET clause, they would
-- only be dead storage.
--
-- This drops the stored text along with the columns; there is no reversal.
-- IF EXISTS keeps the drop idempotent on a database where a partial run or an
-- earlier hand-edit already removed one of them.

ALTER TABLE research_proposals
  DROP COLUMN IF EXISTS abstract,
  DROP COLUMN IF EXISTS objectives,
  DROP COLUMN IF EXISTS methodology,
  DROP COLUMN IF EXISTS expected_output;
