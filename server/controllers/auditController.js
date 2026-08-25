const AuditService = require('../services/auditService');
const { handle } = require('../core/http/handlers');

const AuditController = {
  list: handle(async (req, res) => {
    res.json(await AuditService.list(req.query));
  }),
};

module.exports = AuditController;
