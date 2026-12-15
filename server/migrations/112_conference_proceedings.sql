-- ============================================================
-- Migration 112: Conference Proceedings publication type
-- ============================================================
-- A fourth publication_type, 'conference_proceedings', for papers published
-- in the proceedings of a conference. It owns conference_name,
-- conference_date and conference_location, and shares the existing
-- `publisher` column with books and chapters (server/domain/publication.js
-- TYPE_FIELDS). Like the 045 columns these are nullable and cleared
-- whenever a row is saved as another type.
-- ============================================================

ALTER TABLE publications
  ADD COLUMN IF NOT EXISTS conference_name VARCHAR(255) DEFAULT NULL AFTER isbn,
  ADD COLUMN IF NOT EXISTS conference_date DATE DEFAULT NULL AFTER conference_name,
  ADD COLUMN IF NOT EXISTS conference_location VARCHAR(255) DEFAULT NULL AFTER conference_date;
