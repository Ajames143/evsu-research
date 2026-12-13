const VerificationService = require('../services/verificationService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const VerificationController = {
  list: handle(async (req, res) => {
    res.json(await VerificationService.list(req.query));
  }),

  counts: handle(async (req, res) => {
    res.json(await VerificationService.counts());
  }),

  evidence: handle(async (req, res) => {
    res.json(await VerificationService.evidence(req.params.type, toId(req.params.id)));
  }),

  decide: handle(async (req, res) => {
    const id = toId(req.params.id);
    const { oldValues, newValues } = await VerificationService.decide(req.params.type, id, req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = { record_type: req.params.type, ...newValues };
    res.json({ message: newValues.verification_status === 'verified' ? 'Record verified.' : 'Record returned for correction.' });
  }),
};

module.exports = VerificationController;
