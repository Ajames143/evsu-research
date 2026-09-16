-- ============================================================
-- 080: Faculty Update Cycle
-- ============================================================
-- Absence of information is not absence of progress. Each reporting period
-- ORME opens an update cycle ("Semester 1, AY 2026-2027"); every faculty member
-- goes through their active research records, answers each one ("No change"
-- or "Updated"), then submits. ORME sees who has updated, who has not, and who
-- is past the due date, and every faculty member carries a "last confirmed"
-- date.
--
--   update_cycles              one row per reporting period; open until closed_at
--   update_cycle_confirmations one answer per record per cycle
--   update_cycle_submissions   the faculty member's sign-off for the cycle
--
-- record_type/record_id is polymorphic (proposal, tech_transfer,
-- commercialization), so it carries no foreign key; the service checks that
-- the record exists and belongs to the faculty member.
-- ============================================================

CREATE TABLE IF NOT EXISTS update_cycles (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  opens_on    DATE NOT NULL,
  due_on      DATE NOT NULL,
  closed_at   DATETIME NULL,
  created_by  INT UNSIGNED NULL,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_update_cycles_open (closed_at, opens_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_cycle_confirmations (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cycle_id      INT UNSIGNED NOT NULL,
  faculty_id    INT UNSIGNED NOT NULL,
  record_type   VARCHAR(30)  NOT NULL,
  record_id     INT UNSIGNED NOT NULL,
  response      VARCHAR(20)  NOT NULL,
  note          VARCHAR(500) NULL,
  confirmed_by  INT UNSIGNED NULL,
  confirmed_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cycle_record (cycle_id, record_type, record_id),
  KEY idx_confirmations_faculty (cycle_id, faculty_id),
  FOREIGN KEY (cycle_id)   REFERENCES update_cycles(id) ON DELETE CASCADE,
  FOREIGN KEY (faculty_id) REFERENCES faculty(id)       ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS update_cycle_submissions (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  cycle_id      INT UNSIGNED NOT NULL,
  faculty_id    INT UNSIGNED NOT NULL,
  note          VARCHAR(500) NULL,
  submitted_by  INT UNSIGNED NULL,
  submitted_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_cycle_faculty (cycle_id, faculty_id),
  KEY idx_submissions_faculty (faculty_id, submitted_at),
  FOREIGN KEY (cycle_id)   REFERENCES update_cycles(id) ON DELETE CASCADE,
  FOREIGN KEY (faculty_id) REFERENCES faculty(id)       ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
