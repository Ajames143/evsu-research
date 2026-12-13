-- Use the revised six-school list for new selections. Retain retired rows
-- and historical submission names so existing records remain resolvable.
-- Keep the existing full Architecture name until its replacement is supplied.
INSERT INTO schools (name, sort_order, is_active) VALUES
  ('School of Technology', 1, 1),
  ('School of Arts & Science', 2, 1),
  ('School of Engineering', 3, 1),
  ('School of Education', 4, 1),
  ('School of Architecture & Allied Machine', 5, 1),
  ('School of Accountancy Management & Entrepreneurship', 6, 1)
ON DUPLICATE KEY UPDATE sort_order = VALUES(sort_order), is_active = 1;

UPDATE schools SET is_active = 0
WHERE name NOT IN (
  'School of Technology',
  'School of Arts & Science',
  'School of Engineering',
  'School of Education',
  'School of Architecture & Allied Machine',
  'School of Accountancy Management & Entrepreneurship'
);
