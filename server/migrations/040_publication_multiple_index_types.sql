-- 040_publication_multiple_index_types.sql
-- A paper can be indexed in more than one database at once — the common case
-- being Scopus + Web of Science. `index_type` allowed exactly one value, so
-- faculty had to pick the "main" one and the other index went unrecorded.
--
-- The column now holds a comma-separated list in the canonical order
-- (web_of_science, scopus, aci, non_indexed); routes/publications.js parses,
-- de-duplicates and re-serializes it on every write, and `non_indexed` is
-- only ever stored on its own. VARCHAR(30) cannot hold two of these keys
-- ("web_of_science,scopus" is 21 chars, all three indexed ones 37), so the
-- column is widened. Existing single values stay valid as one-item lists —
-- no data migration is needed.

ALTER TABLE publications MODIFY COLUMN index_type VARCHAR(100) NOT NULL DEFAULT 'non_indexed';
