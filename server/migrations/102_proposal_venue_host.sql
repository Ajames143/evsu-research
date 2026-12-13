ALTER TABLE research_proposals
  ADD COLUMN IF NOT EXISTS venue_host VARCHAR(500) NULL AFTER end_date;
