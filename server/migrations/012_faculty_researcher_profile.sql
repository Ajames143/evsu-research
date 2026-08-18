-- 012_faculty_researcher_profile.sql
-- Expands faculty profiles with researcher identifiers and publications tracking.
-- Adds: School/Campus to departments, researcher ID fields (Google Scholar/ORCID/Scopus)
-- to instructors, and a new publications table with index_type (Web of Science, Scopus,
-- ASEAN Citation Index, non-indexed) and status (ongoing, completed).

ALTER TABLE departments
  ADD COLUMN campus VARCHAR(100) NULL AFTER college;

ALTER TABLE instructors
  ADD COLUMN google_scholar_url VARCHAR(255) NULL AFTER photo,
  ADD COLUMN orcid VARCHAR(50) NULL AFTER google_scholar_url,
  ADD COLUMN scopus_url VARCHAR(255) NULL AFTER orcid;

CREATE TABLE IF NOT EXISTS publications (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  instructor_id     INT UNSIGNED NOT NULL,
  title             VARCHAR(500) NOT NULL,
  index_type        VARCHAR(30) NOT NULL DEFAULT 'non_indexed',
  status            VARCHAR(20) NOT NULL DEFAULT 'ongoing',
  publication_year  SMALLINT UNSIGNED NULL,
  url               VARCHAR(500) NULL,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        TIMESTAMP NULL,
  FOREIGN KEY (instructor_id) REFERENCES instructors(id) ON DELETE CASCADE,
  INDEX idx_instructor_id (instructor_id),
  INDEX idx_status (status),
  INDEX idx_deleted_at (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
