-- ============================================================
-- 082: academic programs under departments
-- ============================================================
-- Analysis runs Campus -> College -> Department -> Program -> Rank -> Faculty,
-- but the hierarchy stopped at department. Programs are the fourth
-- admin-maintained org unit (after campuses and schools, 069), managed from
-- System Configuration and soft-retired the same way.
--
-- Unlike campus and school, a faculty member points at a program by id: a
-- program belongs to one department, and two departments may each run a
-- program with the same name.
-- ============================================================

CREATE TABLE IF NOT EXISTS programs (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  department_id  INT UNSIGNED NOT NULL,
  name           VARCHAR(150) NOT NULL,
  code           VARCHAR(20)  NULL,
  is_active      TINYINT(1)   NOT NULL DEFAULT 1,
  sort_order     INT          NOT NULL DEFAULT 0,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_program_department_name (department_id, name),
  KEY idx_program_active (is_active, sort_order),
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE faculty
  ADD COLUMN IF NOT EXISTS program_id INT UNSIGNED NULL AFTER department_id,
  ADD INDEX IF NOT EXISTS idx_faculty_program (program_id);
