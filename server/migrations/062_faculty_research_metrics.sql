-- 062_faculty_research_metrics.sql
-- Self-reported research impact metrics and a short "what I'm working on now"
-- line. Not live-synced from Google Scholar/Scopus/ORCID — none of those
-- offer a usable public API for this (Scholar has none, Scopus is a paid
-- Elsevier API not configured in this project, ORCID doesn't compute
-- h-index/citations at all) — so these are self-reported, like a CV line,
-- with metrics_updated_at making clear how fresh the number is.

ALTER TABLE faculty
  ADD COLUMN h_index SMALLINT UNSIGNED NULL AFTER scopus_url,
  ADD COLUMN citation_count INT UNSIGNED NULL AFTER h_index,
  ADD COLUMN metrics_updated_at DATE NULL AFTER citation_count,
  ADD COLUMN current_research_focus VARCHAR(300) NULL AFTER bio;
