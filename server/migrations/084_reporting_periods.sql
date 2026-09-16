-- ============================================================
-- 084: reporting periods
-- ============================================================
-- Semesters, academic years and calendar years were typed as dates wherever
-- they were needed. ORME now defines them once in System Configuration
-- ("Semester 1, AY 2026-2027": Aug 1 - Dec 31) and every screen that asks for
-- a period picks from the list: update cycles, and the date filters on the
-- research list and reports.
--
-- update_cycles.period_id records which period a cycle collected updates for.
-- ============================================================

CREATE TABLE IF NOT EXISTS reporting_periods (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(100) NOT NULL,
  period_type  VARCHAR(20)  NOT NULL,
  starts_on    DATE NOT NULL,
  ends_on      DATE NOT NULL,
  is_active    TINYINT(1) NOT NULL DEFAULT 1,
  created_by   INT UNSIGNED NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reporting_period_name (name),
  KEY idx_reporting_period_dates (starts_on, ends_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE update_cycles
  ADD COLUMN IF NOT EXISTS period_id INT UNSIGNED NULL AFTER name,
  ADD INDEX IF NOT EXISTS idx_update_cycles_period (period_id);
