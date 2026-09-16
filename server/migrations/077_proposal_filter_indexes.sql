-- ============================================================
-- 077: indexes behind the Research list filters and analytics
-- ============================================================
-- domain/proposalFilters.js made every classification column filterable and
-- groupable, and GET /proposals/analytics groups by several of them per
-- request. stage, status, submitted_at and (submission_type, cycle_year,
-- quarter) are already indexed (baseline); these cover the rest that are
-- matched with IN (...) or grouped on.
--
-- Campus and college are matched through COALESCE(presenter_*, profile), which
-- an index cannot serve directly; indexing presenter_campus/presenter_college
-- still helps the GROUP BY on records that answer them. research_cluster and
-- the other form-option mirrors are prefix-indexed: VARCHAR(150) in utf8mb4
-- is within InnoDB's key limit, but a prefix keeps the index small.

CREATE INDEX IF NOT EXISTS `idx_proposals_presenter_campus`  ON research_proposals (`presenter_campus`);
CREATE INDEX IF NOT EXISTS `idx_proposals_presenter_college` ON research_proposals (`presenter_college`(100));
CREATE INDEX IF NOT EXISTS `idx_proposals_type_of_research`  ON research_proposals (`type_of_research`);
CREATE INDEX IF NOT EXISTS `idx_proposals_cluster`           ON research_proposals (`research_cluster`(100));
CREATE INDEX IF NOT EXISTS `idx_proposals_created`           ON research_proposals (`created_at`);
CREATE INDEX IF NOT EXISTS `idx_dost_source_of_funding`      ON proposal_dost_entries (`source_of_funding`, `proposal_id`);
