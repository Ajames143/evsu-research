-- 117_saved_papers_cycle.sql
-- Sets the cycle year and quarter of eight saved complete papers that were
-- filed without one, as ORME gave them on 2026-12-14. Without a cycle they
-- matched no single year in the Year filter.
--
-- Each update fills only an empty cycle, so a value set since is kept.

-- 1st Quarter, Cycle Year 2025
UPDATE research_proposals
   SET cycle_year = 2025, quarter = 1
 WHERE id IN (75, 76, 77, 73, 80, 63)
   AND submission_type = 'complete_paper'
   AND cycle_year IS NULL AND quarter IS NULL;

-- 1st Quarter, Cycle Year 2026
UPDATE research_proposals
   SET cycle_year = 2026, quarter = 1
 WHERE id = 71
   AND submission_type = 'complete_paper'
   AND cycle_year IS NULL AND quarter IS NULL;

-- 2nd Quarter, Cycle Year 2024
UPDATE research_proposals
   SET cycle_year = 2024, quarter = 2
 WHERE id = 70
   AND submission_type = 'complete_paper'
   AND cycle_year IS NULL AND quarter IS NULL;
