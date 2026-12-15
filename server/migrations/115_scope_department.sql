-- 115_scope_department.sql
-- Lets admin narrow a coordinator's or executive's area to one department.
--
-- The area was a campus and/or a college (migration 085). A department narrows
-- it further: Tanauan › College of Engineering › Engineering Department. It is
-- optional; NULL keeps the whole campus/college, so every existing scope reads
-- exactly as before. See utils/scope.js orgScopeOf and services/orgScopeService.js.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS scope_department_id INT(10) UNSIGNED NULL DEFAULT NULL AFTER scope_college;

SET @fk_exists := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
     AND CONSTRAINT_NAME = 'fk_users_scope_department'
);
SET @ddl := IF(@fk_exists = 0,
  'ALTER TABLE users ADD CONSTRAINT fk_users_scope_department FOREIGN KEY (scope_department_id) REFERENCES departments(id) ON DELETE SET NULL',
  'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
