-- Tanauan's academic departments use campus-specific IDs for faculty assignments.
-- Names follow the campus undergraduate program directory.
INSERT INTO departments (name, code, college, campus)
SELECT 'Education Department', 'TANAUAN-ED', 'College of Education', 'Tanauan'
WHERE NOT EXISTS (
  SELECT 1 FROM departments WHERE campus = 'Tanauan' AND name IN ('Education', 'Education Department')
);

INSERT INTO departments (name, code, college, campus)
SELECT 'Business, Entrepreneurship, and Management Department', 'TANAUAN-BEM', 'College of Business and Entrepreneurship', 'Tanauan'
WHERE NOT EXISTS (
  SELECT 1 FROM departments WHERE campus = 'Tanauan'
    AND name IN ('Business, Entrepreneurship, and Management', 'Business, Entrepreneurship, and Management Department',
                 'Business, Entrepreneurship, and Management (BEM) Department', 'BEM', 'BEM Department')
);
