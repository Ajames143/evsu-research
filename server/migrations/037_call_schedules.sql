-- 037_call_schedules.sql
-- The published Call for Proposals/Complete Papers calendar.
--
-- Until now the Call page (client/src/pages/CallForProposals.jsx) only listed
-- the (year, quarter, submission_type) buckets and counted what had been
-- submitted into each; the actual RMEC-published schedule — activity dates,
-- deadline of submission, Google Form link and host campus/schools — lived
-- outside the system in a circulated table. This stores it so the same page
-- can show faculty *when* a window closes and *where* to submit.
--
-- One row per (cycle_year, quarter, submission_type), which is exactly the
-- key CategoryCard already renders, so a card maps to at most one schedule.
-- The two activities in a quarter share a deadline in the published table but
-- get their own column here: nothing guarantees that stays true next cycle.

CREATE TABLE IF NOT EXISTS call_schedules (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cycle_year       SMALLINT UNSIGNED NOT NULL,
  quarter          TINYINT UNSIGNED NOT NULL,          -- 1..4
  submission_type  VARCHAR(20) NOT NULL,               -- proposal | complete_paper
  activity_start   DATE NOT NULL,
  -- NULL for a single-day activity; the published table uses ranges
  -- ("September 16-17, 2026") so both ends are kept.
  activity_end     DATE NULL,
  deadline_date    DATE NULL,
  -- NULL means "use the corresponding submission form" — how the published
  -- table phrases the In-House Review rows, which have no separate link.
  submission_link  VARCHAR(500) NULL,
  host             VARCHAR(500) NULL,
  notes            VARCHAR(500) NULL,
  is_published     TINYINT(1) NOT NULL DEFAULT 1,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uq_call_schedule (cycle_year, quarter, submission_type),
  KEY idx_call_schedule_year (cycle_year, quarter),
  CONSTRAINT chk_call_quarter CHECK (quarter BETWEEN 1 AND 4),
  CONSTRAINT chk_call_type CHECK (submission_type IN ('proposal', 'complete_paper')),
  CONSTRAINT chk_call_dates CHECK (activity_end IS NULL OR activity_end >= activity_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The currently circulated 2026 calendar (3rd and 4th Quarter).
INSERT IGNORE INTO call_schedules
  (cycle_year, quarter, submission_type, activity_start, activity_end, deadline_date, submission_link, host)
VALUES
  (2026, 3, 'proposal',       '2026-09-16', '2026-09-17', '2026-08-21', 'https://forms.gle/DfHhyyg1J3a9zrrQ6',
   'Tanauan Campus, School of Technology, School of Education'),
  (2026, 3, 'complete_paper', '2026-09-23', '2026-09-24', '2026-08-21', NULL,
   'Tanauan Campus, School of Technology, School of Education'),
  (2026, 4, 'proposal',       '2026-11-18', '2026-11-19', '2026-10-23', 'https://forms.gle/xK5wWae9KJQvKAc49',
   'Burauen Campus, School of Engineering, School of Architecture and Allied Discipline'),
  (2026, 4, 'complete_paper', '2026-11-25', '2026-11-26', '2026-10-23', NULL,
   'Burauen Campus, School of Engineering, School of Architecture and Allied Discipline');
