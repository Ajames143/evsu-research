-- 118_retire_outputs_of_deleted_research.sql
-- Deleting a study used to leave its research outputs behind: a publication,
-- presentation, tech transfer or commercialization record of a deleted study
-- still showed in the output lists and counts. From now on ProposalService
-- .remove deletes them with the study; this applies the same rule to outputs
-- whose study was deleted before.
--
-- Soft deletes only: each output takes its study's deleted_at, so restoring a
-- study can find and restore exactly the outputs that went with it.
-- Policy documents are left alone: they only cite a study as their source.

UPDATE publications x JOIN research_proposals rp ON rp.id = x.proposal_id
   SET x.deleted_at = rp.deleted_at
 WHERE x.deleted_at IS NULL AND rp.deleted_at IS NOT NULL;

UPDATE dissemination_records x JOIN research_proposals rp ON rp.id = x.proposal_id
   SET x.deleted_at = rp.deleted_at
 WHERE x.deleted_at IS NULL AND rp.deleted_at IS NOT NULL;

UPDATE tech_transfers x JOIN research_proposals rp ON rp.id = x.proposal_id
   SET x.deleted_at = rp.deleted_at
 WHERE x.deleted_at IS NULL AND rp.deleted_at IS NOT NULL;

UPDATE commercialization_records x JOIN research_proposals rp ON rp.id = x.proposal_id
   SET x.deleted_at = rp.deleted_at
 WHERE x.deleted_at IS NULL AND rp.deleted_at IS NOT NULL;

UPDATE research_policy_utilizations x JOIN research_proposals rp ON rp.id = x.proposal_id
   SET x.deleted_at = rp.deleted_at
 WHERE x.deleted_at IS NULL AND rp.deleted_at IS NOT NULL;

UPDATE research_certificates x JOIN research_proposals rp ON rp.id = x.proposal_id
   SET x.deleted_at = rp.deleted_at
 WHERE x.deleted_at IS NULL AND rp.deleted_at IS NOT NULL;
