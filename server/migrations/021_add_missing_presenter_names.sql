-- 021_add_missing_presenter_names.sql
-- Adds the two faculty who were missing from the "Name of Presenter"
-- dropdown roster: Loreta Cinco and Marilou Perez.
--
-- Both already have faculty + users records carrying their exact
-- addresses (loreta.cinco@evsu.edu.ph, marilou.perez@evsu.edu.ph),
-- created by apply_exact_faculty_emails.js — they were simply never
-- added to presenter_names in 015, which left the dropdown at 48 names
-- while the faculty roster held 50.
--
-- presenter_names stores names only; the email lives on users.email,
-- reached via faculty.user_id. Nothing to add here beyond the names.
--
-- NOTE ON FORMAT: the live table stores "Last, First" ("Cinco, Loreta"),
-- not the "First Last" that 015 inserts — the rows were reformatted in
-- the database after 015 ran, by something outside this repo. These two
-- inserts follow the live convention so the names sort and display with
-- the other 48; /api/proposals/meta/presenters orders by name.
--
-- Guarded with NOT EXISTS so re-running is a no-op.

INSERT INTO presenter_names (name)
SELECT 'Cinco, Loreta' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM presenter_names WHERE name = 'Cinco, Loreta');

INSERT INTO presenter_names (name)
SELECT 'Perez, Marilou' FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM presenter_names WHERE name = 'Perez, Marilou');

-- Repair the two rows inserted by the first run of this migration, which
-- used the "First Last" form before the live convention was confirmed.
DELETE FROM presenter_names WHERE name IN ('Loreta Cinco', 'Marilou Perez');
