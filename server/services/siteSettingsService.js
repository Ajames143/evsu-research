const siteSettings = require('../repositories/siteSettingsRepository');
const { BadRequestError } = require('../core/AppError');
const { ALLOWED_KEYS, MAX_ITEMS } = require('../domain/siteSettings');

function parseValue(raw) {
  try {
    return raw ? JSON.parse(raw) : [];
  } catch {
    return raw ? [raw] : [];
  }
}

const SiteSettingsService = {
  /** Public-facing settings the submission forms read. */
  async get() {
    const rows = await siteSettings.findByKeys(ALLOWED_KEYS);
    const result = {};
    for (const key of ALLOWED_KEYS) {
      const row = rows.find(r => r.setting_key === key);
      result[key] = parseValue(row?.setting_value || null);
    }
    return result;
  },

  /**
   * Admin update of one or both instruction lists. Returns the raw before/after
   * JSON strings — what's actually stored — for the audit trail.
   */
  async update(body, userId) {
    const keysToUpdate = ALLOWED_KEYS.filter(key => Object.prototype.hasOwnProperty.call(body, key));
    if (keysToUpdate.length === 0) throw new BadRequestError('No recognised keys provided.');

    const newValues = {};
    for (const key of keysToUpdate) {
      const value = body[key];
      if (!Array.isArray(value)) throw new BadRequestError(`${key} must be an array of strings.`);

      // Sanitise each item — trim whitespace and cap length to prevent runaway content.
      const items = value
        .map(s => (typeof s === 'string' ? s.trim() : String(s).trim()))
        .filter(s => s.length > 0)
        .slice(0, MAX_ITEMS);

      newValues[key] = JSON.stringify(items);
    }

    const existingRows = await siteSettings.findByKeys(keysToUpdate);
    const oldValues = {};
    for (const key of keysToUpdate) {
      oldValues[key] = existingRows.find(r => r.setting_key === key)?.setting_value || null;
    }

    for (const [key, value] of Object.entries(newValues)) {
      await siteSettings.upsert(key, value, userId);
    }

    return { oldValues, newValues };
  },
};

module.exports = SiteSettingsService;
