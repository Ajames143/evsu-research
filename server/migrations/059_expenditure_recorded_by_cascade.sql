-- 059_expenditure_recorded_by_cascade.sql
-- proposal_expenditures.recorded_by (added in 028) had no ON DELETE action,
-- unlike every other FK to users(id) in the schema, which is either CASCADE
-- or SET NULL specifically so retiring a user account (migrations 022-025)
-- never gets blocked by a stray RESTRICT. Its sibling column on the same
-- table, approved_by, already uses SET NULL — bring recorded_by in line.

ALTER TABLE proposal_expenditures
  DROP FOREIGN KEY proposal_expenditures_ibfk_3;

ALTER TABLE proposal_expenditures
  MODIFY COLUMN recorded_by INT UNSIGNED NULL;

ALTER TABLE proposal_expenditures
  ADD CONSTRAINT proposal_expenditures_ibfk_3
    FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE SET NULL;
