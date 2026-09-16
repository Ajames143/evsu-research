-- ============================================================
-- 083: research opportunity ratings
-- ============================================================
-- Three yes/no flags (061) said whether research was a candidate for external
-- funding, tech transfer or commercialization. The office needs more pathways
-- and a strength, not a checkbox:
--
--   external_funding, publication, intellectual_property, tech_transfer,
--   commercialization, policy, extension          rated high | medium | low
--
-- ORME's rating is the official one used in reports; the researcher may
-- suggest a rating beside it. One row per research record per pathway.
--
-- Backfill: every flag that was set becomes an official "high" rating. The
-- flags stay, kept in step with the official rating by the service, because
-- the Funding Opportunities list and the tag filters read them.
-- ============================================================

CREATE TABLE IF NOT EXISTS research_opportunity_ratings (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  proposal_id      INT UNSIGNED NOT NULL,
  dimension        VARCHAR(30)  NOT NULL,
  official_rating  VARCHAR(10)  NULL,
  official_note    VARCHAR(500) NULL,
  rated_by         INT UNSIGNED NULL,
  rated_at         DATETIME     NULL,
  suggested_rating VARCHAR(10)  NULL,
  suggested_note   VARCHAR(500) NULL,
  suggested_by     INT UNSIGNED NULL,
  suggested_at     DATETIME     NULL,
  UNIQUE KEY uq_opportunity (proposal_id, dimension),
  KEY idx_opportunity_official (dimension, official_rating),
  FOREIGN KEY (proposal_id) REFERENCES research_proposals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO research_opportunity_ratings (proposal_id, dimension, official_rating, official_note, rated_at)
SELECT id, 'external_funding', 'high', 'Carried over from the funding-eligible flag', NOW()
  FROM research_proposals WHERE funding_eligible = 1;

INSERT IGNORE INTO research_opportunity_ratings (proposal_id, dimension, official_rating, official_note, rated_at)
SELECT id, 'tech_transfer', 'high', 'Carried over from the tech-transfer potential flag', NOW()
  FROM research_proposals WHERE tech_transfer_potential = 1;

INSERT IGNORE INTO research_opportunity_ratings (proposal_id, dimension, official_rating, official_note, rated_at)
SELECT id, 'commercialization', 'high', 'Carried over from the commercialization potential flag', NOW()
  FROM research_proposals WHERE commercialization_potential = 1;
