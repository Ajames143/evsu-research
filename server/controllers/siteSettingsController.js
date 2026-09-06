const SiteSettingsService = require('../services/siteSettingsService');
const { handle } = require('../core/http/handlers');

const SiteSettingsController = {
  get: handle(async (req, res) => {
    const data = await SiteSettingsService.get();
    res.json({ data });
  }),

  update: handle(async (req, res) => {
    const { oldValues, newValues } = await SiteSettingsService.update(req.body, req.user.id);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    res.json({ message: 'Instructions saved.' });
  }),
};

module.exports = SiteSettingsController;
