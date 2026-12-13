ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_users_role,
  ADD CONSTRAINT chk_users_role
    CHECK (role IN ('admin','coordinator','faculty','staff','director','executive','external_reviewer','ethics_reviewer','monitoring_viewer'));
