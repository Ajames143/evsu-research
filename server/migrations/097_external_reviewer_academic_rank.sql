ALTER TABLE external_reviewer_profiles
  ADD COLUMN IF NOT EXISTS academic_rank VARCHAR(100) NULL AFTER institution;
