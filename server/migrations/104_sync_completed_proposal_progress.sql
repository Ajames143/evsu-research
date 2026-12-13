UPDATE research_proposals
SET progress_percent = 100
WHERE (stage = 'completed' OR status = 'completed')
  AND (progress_percent IS NULL OR progress_percent <> 100);
