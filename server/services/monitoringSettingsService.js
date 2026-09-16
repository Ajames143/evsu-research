const settings = require('../repositories/siteSettingsRepository');
const { BadRequestError } = require('../core/AppError');
const { THRESHOLDS } = require('../domain/monitoringQueue');

/**
 * The Monitoring Queue's day thresholds, editable from System Configuration.
 * Stored in system_settings as monitoring_threshold_<name>; a missing or
 * unreadable value falls back to the default in domain/monitoringQueue.js.
 */
const KEY = (name) => `monitoring_threshold_${name}`;
const NAMES = Object.keys(THRESHOLDS);
const MIN_DAYS = 1;
const MAX_DAYS = 3650;

const DESCRIPTIONS = {
  reviewStalled:    'Days a submission may wait at submitted, hearing or in-house review',
  noProgress:       'Days an ongoing project may go without a progress update',
  noPublication:    'Days after in-house review acceptance with nothing published or disseminated',
  techTransferIdle: 'Days a tech-transfer candidate may go without a case update',
  verificationWait: 'Days a record may wait for ORME to verify its evidence',
  returnedIdle:     'Days a returned record may wait for the faculty member\'s correction',
};

const MonitoringSettingsService = {
  async getThresholds() {
    const rows = await settings.findByKeys(NAMES.map(KEY));
    const stored = Object.fromEntries(rows.map(r => [r.setting_key, Number(r.setting_value)]));
    return Object.fromEntries(NAMES.map(name => {
      const value = stored[KEY(name)];
      return [name, Number.isInteger(value) && value >= MIN_DAYS && value <= MAX_DAYS ? value : THRESHOLDS[name]];
    }));
  },

  /** The thresholds with their defaults and descriptions, for the settings screen. */
  async describe() {
    const current = await MonitoringSettingsService.getThresholds();
    return NAMES.map(name => ({
      name, value: current[name], default: THRESHOLDS[name], description: DESCRIPTIONS[name],
    }));
  },

  async update(body, userId) {
    const changes = {};
    for (const name of NAMES) {
      if (body[name] === undefined) continue;
      const value = Number(body[name]);
      if (!Number.isInteger(value) || value < MIN_DAYS || value > MAX_DAYS) {
        throw new BadRequestError(`Each threshold must be a whole number of days from ${MIN_DAYS} to ${MAX_DAYS}.`);
      }
      changes[name] = value;
    }
    if (!Object.keys(changes).length) throw new BadRequestError('No thresholds to save.');

    for (const [name, value] of Object.entries(changes)) {
      await settings.upsert(KEY(name), String(value), userId);
    }
    return changes;
  },
};

module.exports = MonitoringSettingsService;
