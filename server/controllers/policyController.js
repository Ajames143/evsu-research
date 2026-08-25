const PolicyService = require('../services/policyService');
const { envelope } = require('../core/http/handlers');
const { sendSuccess } = require('../utils/response');
const { toId } = require('../core/ids');
const { discardUpload } = require('../middleware/policyUpload');

/** Route params keep parseId's bare `{ error }` body on a malformed id. */
const policyId = (req) => toId(req.params.id, 'id', { bare: true });

/**
 * Multer writes the attachment to disk before the handler runs, so anything
 * that rejects the request afterwards has to clean up after itself.
 */
async function withUploadCleanup(req, work) {
  try {
    return await work();
  } catch (err) {
    discardUpload(req.file);
    throw err;
  }
}

const PolicyController = {
  list: envelope('Failed to fetch policies')(async (req, res) => {
    const { policies, meta } = await PolicyService.list(req.user, req.query);
    return sendSuccess(res, { policies }, { meta });
  }),

  find: envelope('Failed to fetch policy')(async (req, res) => {
    const policy = await PolicyService.find(policyId(req), req.user);
    return sendSuccess(res, { policy });
  }),

  create: envelope('Failed to create policy')(async (req, res) => withUploadCleanup(req, async () => {
    const { id, audit } = await PolicyService.create(req.body, req.file, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    return sendSuccess(res, { id }, { message: 'Policy created', status: 201 });
  })),

  update: envelope('Failed to update policy')(async (req, res) => withUploadCleanup(req, async () => {
    const { oldValues, newValues } = await PolicyService.update(policyId(req), req.body, req.file, req.user);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    return sendSuccess(res, {}, { message: 'Policy updated' });
  })),

  remove: envelope('Failed to delete policy')(async (req, res) => {
    await PolicyService.remove(policyId(req));
    return sendSuccess(res, {}, { message: 'Policy deleted' });
  }),
};

module.exports = PolicyController;
