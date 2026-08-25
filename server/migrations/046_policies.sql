-- 046_policies.sql
-- Policy repository: the office's issuances (policies, guidelines, memoranda,
-- circulars, manuals) that govern the research process. This is a document
-- register, not part of the proposal workflow — nothing here references
-- research_proposals, because a policy applies to every submission rather
-- than to one.
--
-- Versioning is by supersession rather than by an edit history: publishing a
-- replacement creates a new row pointing at the one it supersedes, and the
-- old row flips to 'superseded' so its file stays reachable for audit. Field
-- level edits are covered by audit_log via the route.

CREATE TABLE IF NOT EXISTS policies (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  policy_number   VARCHAR(50) NULL,
  title           VARCHAR(255) NOT NULL,
  doc_type        VARCHAR(30) NOT NULL DEFAULT 'policy',
                   -- policy | guideline | memorandum | circular | manual
  description     TEXT NULL,
  issuing_office  VARCHAR(150) NULL,
  effective_date  DATE NULL,
  review_date     DATE NULL,
  status          VARCHAR(20) NOT NULL DEFAULT 'draft',
                   -- draft | active | superseded | archived
  supersedes_id   INT UNSIGNED NULL,
  version         VARCHAR(20) NULL,

  -- One attached document per policy, stored the same way proposal documents
  -- are (uuid filename under uploads/, original name kept for display).
  file_name       VARCHAR(255) NULL,
  file_path       VARCHAR(500) NULL,
  file_size       INT UNSIGNED NULL,
  file_type       VARCHAR(120) NULL,

  created_by      INT UNSIGNED NULL,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at      TIMESTAMP NULL DEFAULT NULL,

  FOREIGN KEY (supersedes_id) REFERENCES policies(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by)    REFERENCES users(id)    ON DELETE SET NULL,
  KEY idx_policies_status   (status),
  KEY idx_policies_type     (doc_type),
  KEY idx_policies_deleted  (deleted_at),
  UNIQUE KEY uq_policy_number (policy_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
