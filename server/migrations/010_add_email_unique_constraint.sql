-- 010_add_email_unique_constraint.sql
-- users.email previously had only a non-unique index (001_add_indexes.sql),
-- so concurrent registrations with the same email could both pass the
-- check-then-insert in auth.js/users.js/instructors.js and create duplicate
-- accounts. Enforce uniqueness at the database level as the real guard.

ALTER TABLE users
  DROP INDEX idx_users_email,
  ADD UNIQUE INDEX uq_users_email (email);
