-- ============================================================
-- 086: compliance exemptions
-- ============================================================
-- Compliance now reads Compliant / Exceeded / Partially Compliant / At Risk /
-- Non-Compliant instead of met / not met (server/domain/compliance.js). Policy
-- allows special circumstances, so the ORME Head can exempt a faculty member
-- for a date window, or change what they owe in it, with a stated reason.
--
-- All three min_* NULL  = fully exempt for the window.
-- Any min_* set         = that threshold replaces the rank's for the window;
--                         a NULL one keeps the rank's value.
-- Revoked rows are kept for the record and no longer apply.
-- ============================================================

CREATE TABLE IF NOT EXISTS compliance_exemptions (
  id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  faculty_id            INT UNSIGNED NOT NULL,
  starts_on             DATE NOT NULL,
  ends_on               DATE NOT NULL,
  reason                VARCHAR(500) NOT NULL,
  min_proposals         INT UNSIGNED NULL,
  min_publications      INT UNSIGNED NULL,
  min_completed_papers  INT UNSIGNED NULL,
  created_by            INT UNSIGNED NULL,
  created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  revoked_at            DATETIME NULL,
  revoked_by            INT UNSIGNED NULL,
  KEY idx_compliance_exemptions_faculty (faculty_id, starts_on, ends_on),
  FOREIGN KEY (faculty_id) REFERENCES faculty(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)   ON DELETE SET NULL,
  FOREIGN KEY (revoked_by) REFERENCES users(id)   ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
