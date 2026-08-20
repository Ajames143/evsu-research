-- 030_dissemination_tracking.sql
-- Dissemination/impact tracking beyond the `publications` table (which only
-- covers indexed papers): conference presentations, patents/IP, citations,
-- and media coverage. proposal_id and publication_id are both nullable
-- since a citation or media mention may only be tied to the faculty member,
-- not to a specific proposal or indexed paper.

CREATE TABLE IF NOT EXISTS dissemination_records (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id     INT UNSIGNED NULL,
  publication_id  INT UNSIGNED NULL,
  instructor_id   INT UNSIGNED NOT NULL,
  type            VARCHAR(30) NOT NULL,  -- conference_presentation | patent | citation | media_coverage
  title           VARCHAR(300) NOT NULL,
  venue_or_outlet VARCHAR(200) NULL,
  event_date      DATE NULL,
  url             VARCHAR(500) NULL,
  description     VARCHAR(1000) NULL,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      TIMESTAMP NULL,

  FOREIGN KEY (proposal_id)    REFERENCES research_proposals(id) ON DELETE SET NULL,
  FOREIGN KEY (publication_id) REFERENCES publications(id)       ON DELETE SET NULL,
  FOREIGN KEY (instructor_id)  REFERENCES faculty(id)            ON DELETE CASCADE,
  KEY idx_dissemination_proposal (proposal_id),
  KEY idx_dissemination_instructor (instructor_id),
  KEY idx_dissemination_publication (publication_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
