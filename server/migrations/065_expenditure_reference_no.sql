-- ============================================================
-- Migration 065: Official reference number on an expenditure
-- ============================================================
-- An expenditure recorded the amount, date, description and the budget line it
-- was charged against, but nothing tying it back to the paper trail — the
-- disbursement voucher, official receipt, or purchase order that authorised it.
-- Without that, an approved expenditure could not be reconciled against COA
-- documentation; the approval was traceable to a person but not to a document.
--
-- Nullable, because every row that already exists predates the field and there
-- is no defensible value to backfill them with. The API requires it only for
-- new records, so history stays honest about what was never captured.
-- ============================================================

ALTER TABLE proposal_expenditures
  ADD COLUMN IF NOT EXISTS reference_no VARCHAR(100) NULL AFTER description;

-- Reconciliation goes both ways: from a voucher number to the expenditure, and
-- from an expenditure back to its document. The index serves the first.
CREATE INDEX idx_expenditure_reference ON proposal_expenditures (reference_no);
