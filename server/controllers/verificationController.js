const ExcelJS = require('exceljs');
const VerificationService = require('../services/verificationService');
const { importWorkbook } = require('../services/accomplishmentImportService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');
const { VERIFIABLE_TYPES } = require('../domain/verification');

const STATUS_LABELS = {
  for_verification: 'For Verification',
  returned: 'Returned',
  verified: 'Verified',
};
const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Manila', dateStyle: 'short' });
const exportDate = value => value instanceof Date ? dateFormatter.format(value) : value?.slice(0, 10);

const VerificationController = {
  list: handle(async (req, res) => {
    res.json(await VerificationService.list(req.query));
  }),

  counts: handle(async (req, res) => {
    res.json(await VerificationService.counts());
  }),
  exportAccomplishments: handle(async (req, res) => {
    const rows = await VerificationService.exportRows(req.query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Research Accomplishments');
    sheet.columns = [
      { header: 'Title', width: 60 },
      { header: 'Record Type', width: 25 },
      { header: 'Faculty', width: 30 },
      { header: 'Department', width: 25 },
      { header: 'Campus', width: 20 },
      { header: 'Record Date', width: 16 },
      { header: 'Verification Status', width: 22 },
      { header: 'Decision Date', width: 16 },
      { header: 'Reviewed By', width: 30 },
      { header: 'Remarks', width: 55 },
    ];
    for (const row of rows) {
      sheet.addRow([
        row.title, VERIFIABLE_TYPES[row.record_type].label,
        [row.first_name, row.last_name].filter(Boolean).join(' '),
        row.department, row.campus, exportDate(row.record_date) ?? row.record_year,
        STATUS_LABELS[row.verification_status], exportDate(row.verified_at),
        row.verified_by_name, row.verification_remarks,
      ]);
    }
    sheet.getRow(1).font = { bold: true };
    const buffer = await workbook.xlsx.writeBuffer();
    res.attachment('research-accomplishments.xlsx');
    res.send(Buffer.from(buffer));
  }),
  importAccomplishments: handle(async (req, res) => {
    const result = await importWorkbook(req.file?.buffer, req.user);
    res.locals.auditNewValues = { imported: result.imported, updated: result.updated, profilesUpdated: result.profilesUpdated,
      duplicates: result.duplicates, skipped: result.skipped.length };
    res.json(result);
  }),

  verifyAll: handle(async (req, res) => {
    const result = await VerificationService.verifyAll(req.body || {}, req.user);
    res.locals.auditNewValues = { verified: result.verified, skipped: result.skipped.length, type: req.body?.type || 'all' };
    res.json(result);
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

  unverify: handle(async (req, res) => {
    const id = toId(req.params.id);
    const { oldValues, newValues } = await VerificationService.unverify(req.params.type, id, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = { record_type: req.params.type, ...newValues };
    res.json({ message: 'Record marked as unverified.', verification_status: newValues.verification_status });
  }),
};

module.exports = VerificationController;
