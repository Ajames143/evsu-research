-- 048_commercialization.sql
-- Commercialization: what happened to an output once it reached a market.
--
-- The third leg of "Publication, Commercialization and Presentation". The other
-- two already exist — `publications` holds the papers and dissemination_records
-- of type conference_presentation holds the presentations — so only this one
-- needed a table, and it is surfaced as a third tab on the Publications page
-- rather than as a separate screen.
--
-- Distinct from tech_transfers: a transfer case ends when the technology is in
-- the partner's hands; a commercialization record starts there and tracks the
-- product over time (readiness, launch, revenue). tech_transfer_id links the
-- two when the product came out of a transfer, and is null when it did not.

CREATE TABLE IF NOT EXISTS commercialization_records (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id       INT UNSIGNED NULL,
  tech_transfer_id  INT UNSIGNED NULL,
  instructor_id     INT UNSIGNED NOT NULL,

  product_name      VARCHAR(300) NOT NULL,
  description       TEXT NULL,

  stage             VARCHAR(30) NOT NULL DEFAULT 'prototype',
                     -- prototype | pilot | market_ready | launched | scaled | discontinued

  -- Technology Readiness Level, 1–9. Stored as the raw number rather than a
  -- band so a report can group it however it likes.
  readiness_level   TINYINT UNSIGNED NULL,

  market            VARCHAR(200) NULL,
  partner_name      VARCHAR(200) NULL,
  partner_type      VARCHAR(30) NULL,
                     -- industry | lgu | ngo | academic | government | cooperative
  launch_date       DATE NULL,

  -- Peso amounts; DECIMAL rather than FLOAT so totals in reports are exact.
  revenue_to_date   DECIMAL(14,2) NULL,
  units_sold        INT UNSIGNED NULL,

  remarks           VARCHAR(1000) NULL,

  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at        TIMESTAMP NULL DEFAULT NULL,

  FOREIGN KEY (proposal_id)      REFERENCES research_proposals(id) ON DELETE SET NULL,
  FOREIGN KEY (tech_transfer_id) REFERENCES tech_transfers(id)     ON DELETE SET NULL,
  FOREIGN KEY (instructor_id)    REFERENCES faculty(id)            ON DELETE CASCADE,
  KEY idx_comm_instructor (instructor_id),
  KEY idx_comm_proposal   (proposal_id),
  KEY idx_comm_stage      (stage),
  KEY idx_comm_deleted    (deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
