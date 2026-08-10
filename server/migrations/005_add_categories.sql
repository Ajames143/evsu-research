-- ============================================================
-- Migration 005: Research categories & tags
-- ============================================================

CREATE TABLE IF NOT EXISTS research_categories (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  slug        VARCHAR(100) NOT NULL UNIQUE,
  description VARCHAR(255),
  color       VARCHAR(7) DEFAULT '#8B1218' COMMENT 'Hex color for UI badge',
  icon        VARCHAR(50) DEFAULT 'fa-folder',
  is_active   TINYINT(1) DEFAULT 1,
  sort_order  SMALLINT UNSIGNED DEFAULT 0,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_cat_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Junction table: proposal ↔ category (many-to-many)
CREATE TABLE IF NOT EXISTS proposal_categories (
  proposal_id  INT UNSIGNED NOT NULL,
  category_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY  (proposal_id, category_id),
  FOREIGN KEY  (proposal_id)  REFERENCES research_proposals(id) ON DELETE CASCADE,
  FOREIGN KEY  (category_id)  REFERENCES research_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default categories
INSERT IGNORE INTO research_categories (name, slug, color, icon, sort_order) VALUES
  ('Applied Sciences',      'applied-sciences',      '#8B1218', 'fa-flask',           1),
  ('Social Sciences',       'social-sciences',       '#1E3A8A', 'fa-users',           2),
  ('Education Research',    'education-research',    '#D97706', 'fa-graduation-cap',  3),
  ('Health & Medicine',     'health-medicine',       '#059669', 'fa-heartbeat',       4),
  ('Engineering',           'engineering',           '#7C3AED', 'fa-cogs',            5),
  ('Information Technology','information-technology','#0891B2', 'fa-laptop-code',     6),
  ('Agriculture',           'agriculture',           '#65A30D', 'fa-seedling',        7),
  ('Business & Management', 'business-management',   '#DB2777', 'fa-chart-line',      8);
