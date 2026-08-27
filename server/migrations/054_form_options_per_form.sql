-- ============================================================
-- Migration 054: Scope form_options per submission form
--
-- form_options was one shared catalogue that only the R&D Proposal form
-- actually read — the In-House Review (complete_paper) form asked the same
-- three DOST/URDEA questions (Type of Research, Socioeconomic Objective,
-- Cluster) as hard-coded radio groups in ProposalCreate.jsx. Editing the
-- shared catalogue from /form-options silently changed nothing on the
-- In-House Review form, which was confusing for an admin who couldn't tell
-- which form they were affecting.
--
-- form_type splits the catalogue in two so each form has its own editable
-- rows. Existing rows default to 'proposal' (the form they already served).
-- Cluster and Socioeconomic Objective are duplicated for 'complete_paper' so
-- the In-House Review form gets a starting catalogue matching what its
-- hard-coded radio groups already showed; a new 'type_of_research' list is
-- seeded for the DOST "Type of Research" question, which proposals don't
-- ask.
-- ============================================================

ALTER TABLE form_options
  ADD COLUMN form_type VARCHAR(20) NOT NULL DEFAULT 'proposal'
    COMMENT 'proposal | complete_paper — which submission form this option belongs to'
    AFTER list_key;

ALTER TABLE form_options DROP INDEX uq_form_option_label;
ALTER TABLE form_options ADD UNIQUE KEY uq_form_option_label (list_key, form_type, label(191));

ALTER TABLE form_options DROP INDEX idx_form_option_list;
ALTER TABLE form_options ADD KEY idx_form_option_list (list_key, form_type, is_active, sort_order);

-- The In-House Review form's own "Type of Research" question (DOST Survey).
INSERT IGNORE INTO form_options (list_key, form_type, code, label, parent_id, sort_order) VALUES
  ('type_of_research', 'complete_paper', NULL, 'Basic Research', NULL, 1),
  ('type_of_research', 'complete_paper', NULL, 'Applied Research', NULL, 2),
  ('type_of_research', 'complete_paper', NULL, 'Experimental Development', NULL, 3);

-- Cluster and Socioeconomic Objective, duplicated into their own
-- complete_paper rows so the two forms can be edited independently from now
-- on. Selected via a derived table so MySQL doesn't complain about reading
-- and writing form_options in the same statement.
INSERT IGNORE INTO form_options (list_key, form_type, code, label, parent_id, sort_order)
SELECT list_key, 'complete_paper', code, label, NULL, sort_order
  FROM (
    SELECT list_key, code, label, sort_order
      FROM form_options
     WHERE list_key IN ('cluster', 'socioeconomic_objective') AND form_type = 'proposal'
  ) AS src;
