-- 047_tech_transfer.sql
-- Technology transfer: the pipeline that carries a research output out of the
-- university and into someone else's hands.
--
-- This is deliberately not the same thing as the `patent` rows in
-- dissemination_records. Those are output records — "this IP exists" — and stay
-- where they are. A tech_transfers row is the *case*: the disclosure, the IP
-- filing that may follow, the partner it is licensed or handed to, and the
-- agreement that governs it. One case moves through stages over years; a
-- dissemination record is a dated fact that never changes.
--
-- proposal_id is nullable because a disclosure can arrive from work that was
-- never a funded proposal, but instructor_id is not — every case has an owner.

CREATE TABLE IF NOT EXISTS tech_transfers (
  id                  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id         INT UNSIGNED NULL,
  instructor_id       INT UNSIGNED NOT NULL,

  title               VARCHAR(300) NOT NULL,
  description         TEXT NULL,

  stage               VARCHAR(30) NOT NULL DEFAULT 'disclosure',
                       -- disclosure | ip_filed | ip_granted | licensed | deployed | adopted

  -- Intellectual property, filled in from ip_filed onward.
  ip_type             VARCHAR(30) NULL,
                       -- patent | utility_model | industrial_design | copyright
                       -- | trademark | trade_secret
  ip_application_no   VARCHAR(100) NULL,
  ip_registration_no  VARCHAR(100) NULL,
  ip_filing_date      DATE NULL,
  ip_grant_date       DATE NULL,

  -- The receiving side, filled in from licensed onward.
  transfer_mode       VARCHAR(30) NULL,
                       -- license | assignment | joint_venture | mou
                       -- | non_commercial_adoption
  partner_name        VARCHAR(200) NULL,
  partner_type        VARCHAR(30) NULL,
                       -- industry | lgu | ngo | academic | government | cooperative
  agreement_ref       VARCHAR(100) NULL,
  agreement_date      DATE NULL,
  agreement_end_date  DATE NULL,

  status              VARCHAR(20) NOT NULL DEFAULT 'active',
                       -- active | completed | terminated
  remarks             VARCHAR(1000) NULL,

  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at          TIMESTAMP NULL DEFAULT NULL,

  FOREIGN KEY (proposal_id)   REFERENCES research_proposals(id) ON DELETE SET NULL,
  FOREIGN KEY (instructor_id) REFERENCES faculty(id)            ON DELETE CASCADE,
  KEY idx_tt_instructor (instructor_id),
  KEY idx_tt_proposal   (proposal_id),
  KEY idx_tt_stage      (stage),
  KEY idx_tt_deleted    (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
