-- 016_proposal_dost_entries.sql
-- Backs the EVSU In-House Review Submission form's per-person DOST Survey
-- fields (Highest Qualifications, Area of Specialization/Discipline, Age,
-- Sex, Estimated % of Time Spent in R&D) for each Presenter and Co-Author.
-- One row per person per proposal; entry_role + sort_order preserve which
-- Presenter #N / Co-Author N the row belongs to and their add/remove order.

CREATE TABLE IF NOT EXISTS proposal_dost_entries (
  id                 INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id        INT UNSIGNED NOT NULL,
  entry_role         VARCHAR(10)  NOT NULL,   -- 'presenter' | 'co_author'
  sort_order         INT UNSIGNED NOT NULL DEFAULT 0,
  name               VARCHAR(200) NULL,
  qualification      VARCHAR(150) NULL,
  specialization     VARCHAR(100) NULL,
  age                SMALLINT UNSIGNED NULL,
  sex                VARCHAR(20)  NULL,
  time_spent_percent TINYINT UNSIGNED NULL,   -- 10..100, step 10
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_dost_proposal (proposal_id, entry_role, sort_order),
  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
