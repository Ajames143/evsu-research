const { BaseRepository } = require('../data/BaseRepository');

/** The subset of system_settings exposed to the Site Settings admin screen. */
class SiteSettingsRepository extends BaseRepository {
  constructor() {
    super('system_settings');
  }

  findByKeys(keys) {
    const placeholders = keys.map(() => '?').join(', ');
    return this.rows(
      `SELECT setting_key, setting_value FROM system_settings WHERE setting_key IN (${placeholders})`,
      keys
    );
  }

  upsert(key, value, userId) {
    return this.run(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [key, value, userId]
    );
  }
}

module.exports = new SiteSettingsRepository();
