-- ============================================================
-- 091: research policy utilization
-- ============================================================
-- The Version 1 spec follows research into policy:
--   Potential → Recommendation Prepared → Submitted to Stakeholder → Adopted → Implemented
--
-- The Policies page is a register of issued documents (draft / active /
-- superseded / archived) and cannot hold a recommendation that has no
-- document yet, so this pipeline lives on the research instead. Once a policy
-- is adopted it can point at its register entry through policy_id.
--
-- Like other faculty-reported outputs (migration 079), a record waits for
-- ORME verification and only verified ones count.
-- ============================================================

CREATE TABLE IF NOT EXISTS research_policy_utilizations (
  id                    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id           INT UNSIGNED NOT NULL,
  instructor_id         INT UNSIGNED NOT NULL,
  title                 VARCHAR(300) NOT NULL,
  stage                 VARCHAR(30)  NOT NULL DEFAULT 'potential',
  stakeholder           VARCHAR(200) NULL,
  policy_id             INT UNSIGNED NULL,
  stage_date            DATE NULL,
  description           VARCHAR(1000) NULL,
  created_by            INT UNSIGNED NULL,
  created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at            TIMESTAMP NULL DEFAULT NULL,
  verification_status   VARCHAR(20)  NOT NULL DEFAULT 'for_verification',
  verification_remarks  VARCHAR(500) NULL,
  verified_by           INT UNSIGNED NULL,
  verified_at           DATETIME NULL,
  KEY idx_rpu_proposal (proposal_id),
  KEY idx_rpu_instructor (instructor_id),
  KEY idx_rpu_verification (verification_status),
  FOREIGN KEY (proposal_id)   REFERENCES research_proposals(id) ON DELETE CASCADE,
  FOREIGN KEY (instructor_id) REFERENCES faculty(id)            ON DELETE CASCADE,
  FOREIGN KEY (policy_id)     REFERENCES policies(id)           ON DELETE SET NULL,
  FOREIGN KEY (created_by)    REFERENCES users(id)              ON DELETE SET NULL,
  FOREIGN KEY (verified_by)   REFERENCES users(id)              ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
