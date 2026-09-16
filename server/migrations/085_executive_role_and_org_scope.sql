-- ============================================================
-- 085: Executive role and organisational scope
-- ============================================================
-- Two changes to who sees what:
--
-- 1. A read-only Executive role for university management (President, Vice
--    Presidents, Campus Directors, Deans): dashboards, reports and research
--    records, no edits. users.role is already VARCHAR(20) (migration 011), so
--    the new value needs no column change.
--
-- 2. Research Coordinators and Executives can be limited to one campus or one
--    college:
--
--      scope_campus   a campuses.name — the campus's research
--      scope_college  a departments.college — that college's research
--
--    A record belongs to the campus and college of the researcher who owns it
--    (their profile campus, else their department's; their department's
--    college). An Executive with no scope sees the whole university; a
--    Coordinator with no scope sees nothing until the ORME Head assigns one.
-- ============================================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS scope_campus  VARCHAR(100) NULL AFTER position,
  ADD COLUMN IF NOT EXISTS scope_college VARCHAR(150) NULL AFTER scope_campus;
