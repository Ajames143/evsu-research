-- 033_seed_outcomes_demo_data.sql
-- Demo data for the 5 new M&E modules (outcomes/indicators, milestones,
-- budget, ethics review, dissemination), attached to the 8 proposals
-- reassigned off the "Unassigned" placeholder in migration 032. Covers a
-- mix of states per module (on-track/exceeded indicators, done/overdue
-- milestones, pending/approved/rejected expenditures, every ethics status,
-- every dissemination type) so each new page has something real to show.
--
-- One overdue milestone (proposal 4) and one long-pending ethics review
-- (proposal 1, submitted 20 days ago) are deliberate — they exist to
-- demonstrate server/services/reminderService.js on the next cron tick or
-- a manual POST /api/reminders/run.

-- ── Indicators ───────────────────────────────────────────────────────────
INSERT INTO proposal_indicators (proposal_id, name, unit, baseline_value, target_value, target_date) VALUES
  (1,  'Prediction model accuracy',            '%',         60,   90, DATE_ADD(CURDATE(), INTERVAL 45 DAY)),
  (2,  'Annotated Waray-Waray sentences',       'sentences',  0, 5000, DATE_SUB(CURDATE(), INTERVAL 10 DAY)),
  (3,  'Partner farms piloted',                 'farms',      0,   10, DATE_ADD(CURDATE(), INTERVAL 90 DAY)),
  (4,  'Flood-prone zones mapped',               'zones',      5,   25, DATE_ADD(CURDATE(), INTERVAL 30 DAY)),
  (5,  'SMEs onboarded to platform',             'businesses', 0,   50, DATE_SUB(CURDATE(), INTERVAL 5 DAY)),
  (6,  'Employees completing training',          'persons',    0,  200, DATE_ADD(CURDATE(), INTERVAL 60 DAY)),
  (13, 'Fern species classification accuracy',   '%',         70,   95, DATE_ADD(CURDATE(), INTERVAL 20 DAY));

-- ── Indicator readings — one each, matched back to the indicator by
--    (proposal_id, name) since this is a fresh table and that pair is unique
--    across the rows just inserted above.
INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by)
SELECT id, 78, CURDATE() - INTERVAL 3 DAY, 'Validation set accuracy after third training round.', 19
FROM proposal_indicators WHERE proposal_id = 1 AND name = 'Prediction model accuracy';

INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by)
SELECT id, 5200, CURDATE() - INTERVAL 10 DAY, 'Exceeded target ahead of dataset freeze.', 20
FROM proposal_indicators WHERE proposal_id = 2 AND name = 'Annotated Waray-Waray sentences';

INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by)
SELECT id, 3, CURDATE() - INTERVAL 7 DAY, 'First batch of pilot farms enrolled.', 21
FROM proposal_indicators WHERE proposal_id = 3 AND name = 'Partner farms piloted';

INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by)
SELECT id, 14, CURDATE() - INTERVAL 2 DAY, 'Barangay-level zones mapped so far.', 22
FROM proposal_indicators WHERE proposal_id = 4 AND name = 'Flood-prone zones mapped';

INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by)
SELECT id, 55, CURDATE() - INTERVAL 5 DAY, 'Final onboarding count at project close.', 23
FROM proposal_indicators WHERE proposal_id = 5 AND name = 'SMEs onboarded to platform';

INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by)
SELECT id, 40, CURDATE() - INTERVAL 1 DAY, 'First training batch completed.', 24
FROM proposal_indicators WHERE proposal_id = 6 AND name = 'Employees completing training';

INSERT INTO indicator_readings (indicator_id, actual_value, as_of_date, remarks, recorded_by)
SELECT id, 82, CURDATE() - INTERVAL 4 DAY, 'Accuracy after adding augmented training images.', 26
FROM proposal_indicators WHERE proposal_id = 13 AND name = 'Fern species classification accuracy';

-- ── Milestones ───────────────────────────────────────────────────────────
INSERT INTO proposal_milestones (proposal_id, title, due_date, status, completed_at) VALUES
  (1,  'Data collection completed',        CURDATE() - INTERVAL 20 DAY, 'done',        CURDATE() - INTERVAL 18 DAY),
  (1,  'Model v1 trained',                 CURDATE() + INTERVAL 10 DAY, 'in_progress', NULL),
  (1,  'Final evaluation report',          CURDATE() + INTERVAL 40 DAY, 'pending',     NULL),
  (2,  'Dataset finalized',                CURDATE() - INTERVAL 60 DAY, 'done',        CURDATE() - INTERVAL 58 DAY),
  (2,  'Model published',                  CURDATE() - INTERVAL 12 DAY, 'done',        CURDATE() - INTERVAL 11 DAY),
  (3,  'Sensor installation',               CURDATE() - INTERVAL 15 DAY, 'done',        CURDATE() - INTERVAL 14 DAY),
  (3,  'Pilot harvest review',              CURDATE() + INTERVAL 75 DAY, 'pending',     NULL),
  (4,  'GIS layer integration',             CURDATE() - INTERVAL 30 DAY, 'done',        CURDATE() - INTERVAL 28 DAY),
  (4,  'Community risk workshop',           CURDATE() - INTERVAL 9 DAY,  'pending',     NULL),  -- deliberately overdue
  (5,  'Platform launch',                   CURDATE() - INTERVAL 40 DAY, 'done',        CURDATE() - INTERVAL 40 DAY),
  (5,  'Vendor onboarding wrap-up',         CURDATE() - INTERVAL 6 DAY,  'done',        CURDATE() - INTERVAL 6 DAY),
  (6,  'Training module design',            CURDATE() - INTERVAL 10 DAY, 'done',        CURDATE() - INTERVAL 9 DAY),
  (6,  'Pilot training session',            CURDATE() + INTERVAL 14 DAY, 'pending',     NULL),
  (7,  'Prepare full proposal for submission', CURDATE() + INTERVAL 7 DAY, 'in_progress', NULL),
  (13, 'Model deployment to production',    CURDATE() + INTERVAL 5 DAY,  'pending',     NULL);

-- ── Budget allocations + expenditures (only proposals with an approved
--    budget > 0; the draft proposal 7 and zero-budget proposal 13 have none) ──
INSERT INTO proposal_budget_lines (proposal_id, category, allocated_amount, notes) VALUES
  (1, 'Personnel',        80000, 'Research assistants and student aides'),
  (1, 'Equipment',        40000, 'GPU workstation for model training'),
  (1, 'Supplies',         30000, NULL),
  (2, 'Personnel',        70000, NULL),
  (2, 'Travel',           20000, 'Fieldwork for native speaker interviews'),
  (2, 'Supplies',         30000, NULL),
  (3, 'Equipment',       120000, 'IoT soil/moisture sensors'),
  (3, 'Personnel',        50000, NULL),
  (3, 'Travel',           30000, 'Farm site visits'),
  (4, 'Equipment',       150000, 'Drone and GIS licenses'),
  (4, 'Personnel',       100000, NULL),
  (4, 'Supplies',         50000, NULL),
  (5, 'Personnel',        60000, NULL),
  (5, 'Software/Hosting', 40000, 'Cloud hosting and payment gateway fees'),
  (5, 'Marketing',        20000, 'SME onboarding campaign'),
  (6, 'Training Materials',40000, NULL),
  (6, 'Personnel',        45000, NULL),
  (6, 'Venue',             10000, NULL);

INSERT INTO proposal_expenditures (proposal_id, budget_line_id, amount, expense_date, description, recorded_by, approval_status, approved_by, approved_at) VALUES
  (1, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 1 AND category = 'Equipment'),
      25000, CURDATE() - INTERVAL 15 DAY, 'GPU workstation purchase', 19, 'approved', 46, CURDATE() - INTERVAL 14 DAY),
  (1, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 1 AND category = 'Supplies'),
      5000,  CURDATE() - INTERVAL 2 DAY,  'Cloud compute credits',    19, 'pending',  NULL, NULL),
  (2, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 2 AND category = 'Personnel'),
      68000, CURDATE() - INTERVAL 50 DAY, 'Research assistant stipends', 20, 'approved', 41, CURDATE() - INTERVAL 48 DAY),
  (2, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 2 AND category = 'Travel'),
      19500, CURDATE() - INTERVAL 40 DAY, 'Fieldwork travel and lodging', 20, 'approved', 41, CURDATE() - INTERVAL 38 DAY),
  (3, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 3 AND category = 'Equipment'),
      90000, CURDATE() - INTERVAL 12 DAY, 'Sensor array procurement', 21, 'approved', 43, CURDATE() - INTERVAL 10 DAY),
  (4, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 4 AND category = 'Equipment'),
      60000, CURDATE() - INTERVAL 20 DAY, 'Drone unit and GIS software licenses', 22, 'approved', 46, CURDATE() - INTERVAL 18 DAY),
  (4, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 4 AND category = 'Personnel'),
      20000, CURDATE() - INTERVAL 3 DAY,  'Field surveyor honoraria', 22, 'pending', NULL, NULL),
  (5, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 5 AND category = 'Software/Hosting'),
      38000, CURDATE() - INTERVAL 45 DAY, 'Annual hosting and gateway fees', 23, 'approved', 41, CURDATE() - INTERVAL 44 DAY),
  (5, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 5 AND category = 'Marketing'),
      18500, CURDATE() - INTERVAL 35 DAY, 'Onboarding campaign materials', 23, 'approved', 41, CURDATE() - INTERVAL 33 DAY),
  (6, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 6 AND category = 'Training Materials'),
      20000, CURDATE() - INTERVAL 8 DAY,  'Printed training modules', 24, 'approved', 43, CURDATE() - INTERVAL 6 DAY),
  (6, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 6 AND category = 'Venue'),
      8000,  CURDATE() - INTERVAL 4 DAY,  'Training venue rental (2 days)', 24, 'pending', NULL, NULL),
  (6, (SELECT id FROM proposal_budget_lines WHERE proposal_id = 6 AND category = 'Personnel'),
      2000,  CURDATE() - INTERVAL 20 DAY, 'Duplicate facilitator claim', 24, 'rejected', 43, CURDATE() - INTERVAL 18 DAY);

-- ── Ethics reviews — one of every status, so the full workflow is visible ──
INSERT INTO proposal_ethics_reviews (proposal_id, protocol_number, submission_date, reviewer_id, status, decision_date, remarks) VALUES
  (1,  'EVSU-ERC-2026-001', CURDATE() - INTERVAL 20 DAY, NULL, 'pending',            NULL,                        NULL),
  (2,  'EVSU-ERC-2025-014', CURDATE() - INTERVAL 55 DAY, 41,   'approved',           CURDATE() - INTERVAL 50 DAY, 'Cleared — minimal risk, informed consent on file.'),
  (3,  'EVSU-ERC-2026-002', CURDATE() - INTERVAL 25 DAY, 43,   'approved',           CURDATE() - INTERVAL 20 DAY, 'Approved with standard field-site consent protocol.'),
  (4,  'EVSU-ERC-2026-003', CURDATE() - INTERVAL 18 DAY, 46,   'revision_required',  CURDATE() - INTERVAL 15 DAY, 'Please clarify data retention period for barangay survey responses.'),
  (5,  'EVSU-ERC-2025-020', CURDATE() - INTERVAL 70 DAY, 41,   'approved',           CURDATE() - INTERVAL 65 DAY, 'Cleared — no personal data collected beyond business registration.'),
  (13, 'EVSU-ERC-2026-004', CURDATE() - INTERVAL 10 DAY, 43,   'rejected',           CURDATE() - INTERVAL 7 DAY,  'Specimen collection permit not yet secured from DENR.');

-- ── Dissemination — one of each type across a few proposals ─────────────
INSERT INTO dissemination_records (proposal_id, publication_id, instructor_id, type, title, venue_or_outlet, event_date, url, description) VALUES
  (2,  NULL, 28, 'conference_presentation', 'Low-Resource NLP for Philippine Languages', 'PACLIC 38', CURDATE() - INTERVAL 25 DAY, NULL, 'Presented the annotation pipeline and baseline model results.'),
  (2,  NULL, 28, 'citation',                'Cited by 3 follow-up NLP studies', 'Google Scholar', CURDATE() - INTERVAL 8 DAY, NULL, NULL),
  (3,  NULL, 29, 'conference_presentation', 'IoT-Based Precision Farming for Smallholders', 'DOST Region 8 R&D Symposium', CURDATE() - INTERVAL 12 DAY, NULL, NULL),
  (5,  NULL, 31, 'media_coverage',          'EVSU-built platform helps local SMEs go online', 'EVSU Research Bulletin', CURDATE() - INTERVAL 30 DAY, NULL, NULL),
  (13, NULL, 34, 'conference_presentation', 'Deep Learning for Regional Fern Taxonomy', 'National Biodiversity Congress', CURDATE() - INTERVAL 3 DAY, NULL, NULL);
