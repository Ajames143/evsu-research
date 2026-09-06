-- 057_budget_amount_checks.sql
-- Enforce positive-only amounts at the database level to complement the
-- service-layer Number.isFinite && > 0 guards added in budgetService.js.
-- A CHECK constraint is the last line of defence: it fires even if a
-- future code path bypasses the service (direct SQL, migrations, seeds).

ALTER TABLE proposal_budget_lines
  ADD CONSTRAINT chk_budget_line_amount_positive
    CHECK (allocated_amount > 0);

ALTER TABLE proposal_expenditures
  ADD CONSTRAINT chk_expenditure_amount_positive
    CHECK (amount > 0);
