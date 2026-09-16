const CertificateService = require('../services/certificateService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const CertificateController = {
  list: handle(async (req, res) => {
    res.json(await CertificateService.listCertificates(req.query, req.user));
  }),

  pendingCount: handle(async (req, res) => {
    res.json(await CertificateService.getPendingCount(req.user));
  }),

  byPublication: handle(async (req, res) => {
    const list = await CertificateService.getByPublicationId(toId(req.params.pubId), req.user);
    res.json({ data: list });
  }),

  getById: handle(async (req, res) => {
    const cert = await CertificateService.getCertificateById(toId(req.params.id), req.user);
    res.json({ data: cert });
  }),

  render: handle(async (req, res) => {
    res.json(await CertificateService.renderCertificate(toId(req.params.id), req.user));
  }),

  request: handle(async (req, res) => {
    const { certificate_type, source_id, publication_id, creative_work, purpose, remarks } = req.body;
    // publication_id is what clients sent before there was more than one type.
    const rawId = source_id ?? publication_id;
    const cert = await CertificateService.requestCertificate({
      certificateType: certificate_type,
      sourceId: rawId === undefined || rawId === null || rawId === '' ? null : toId(rawId),
      creativeWork: creative_work,
      requestedByUser: req.user,
      purpose,
      remarks,
    });
    res.status(201).json({
      message: 'Certificate request submitted successfully.',
      data: cert,
    });
  }),

  approve: handle(async (req, res) => {
    const cert = await CertificateService.approveAndGenerate(
      toId(req.params.id),
      req.body,
      req.user
    );
    res.json({
      message: 'Certificate approved and marked ready for pickup.',
      data: cert,
    });
  }),

  readyForPickup: handle(async (req, res) => {
    const cert = await CertificateService.markReadyForPickup(
      toId(req.params.id),
      req.body,
      req.user
    );
    res.json({
      message: 'Certificate marked ready for pickup and faculty notified.',
      data: cert,
    });
  }),

  reject: handle(async (req, res) => {
    const cert = await CertificateService.rejectRequest(
      toId(req.params.id),
      req.body,
      req.user
    );
    res.json({
      message: 'Certificate request declined.',
      data: cert,
    });
  }),

  remove: handle(async (req, res) => {
    const deleted = await CertificateService.deleteRequest(toId(req.params.id), req.user);
    res.json({
      message: 'Certificate request deleted.',
      data: deleted,
    });
  }),

  getSettings: handle(async (_req, res) => {
    res.json({ data: await CertificateService.getSettings() });
  }),

  updateSettings: handle(async (req, res) => {
    const updated = await CertificateService.updateSettings(req.body, req.user);
    res.json({
      message: 'Certificate settings updated successfully.',
      data: updated,
    });
  }),

  uploadTemplate: handle(async (req, res) => {
    const result = await CertificateService.uploadTemplate(req.params.type, req.file, req.user);
    res.status(201).json(result);
  }),

  clearTemplate: handle(async (req, res) => {
    res.json(await CertificateService.clearTemplate(req.params.type, req.user));
  }),
};

module.exports = CertificateController;
