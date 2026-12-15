const ProposalService = require('../services/proposalService');
const ResearchOutputService = require('../services/researchOutputService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const proposalId = (req) => toId(req.params.id);

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const ProposalController = {
  list: handle(async (req, res) => {
    res.json(await ProposalService.list(req.user, req.query));
  }),

  outputRecords: handle(async (req, res) => {
    res.json(await ResearchOutputService.list(req.user, req.query));
  }),

  analytics: handle(async (req, res) => {
    res.json(await ProposalService.analytics(req.user, req.query));
  }),

  filterOptions: handle(async (req, res) => {
    res.json(await ProposalService.filterOptions(req.user));
  }),

  export: handle(async (req, res) => {
    const result = await ProposalService.export(req.user, req.query);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    if (result.format === 'csv') {
      res.type('text/csv; charset=utf-8').send(result.body);
      return;
    }
    res.setHeader('Content-Type', XLSX_MIME);
    await result.workbook.xlsx.write(res);
    res.end();
  }),

  listPresenters: handle(async (req, res) => {
    res.json(await ProposalService.listPresenters(req.user));
  }),

  listDocuments: handle(async (req, res) => {
    res.json(await ProposalService.listDocuments(req.user, req.query));
  }),

  checkSimilar: handle(async (req, res) => {
    const { title, exclude_id } = req.query;
    res.json(await ProposalService.checkSimilar(title, req.user, exclude_id ? Number(exclude_id) : undefined));
  }),

  quickCreate: handle(async (req, res) => {
    const { id, message, audit } = await ProposalService.quickCreate(req.body, req.files, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message, id });
  }),

  startCompletePaper: handle(async (req, res) => {
    const { id, existing, message, audit } = await ProposalService.startCompletePaper(proposalId(req), req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(existing ? 200 : 201).json({ message, id, existing });
  }),

  updateDraftForm: handle(async (req, res) => {
    const { id, audit } = await ProposalService.updateDraftForm(req.params.id, req.body, req.files, req.user);
    res.locals.auditEntityId = id;
    res.locals.auditNewValues = audit;
    res.json({ id, message: 'Draft details updated.' });
  }),

  find: handle(async (req, res) => {
    res.json(await ProposalService.find(proposalId(req), req.user, { includeReadiness: req.query.readiness === '1' }));
  }),

  create: handle(async (req, res) => {
    const { id, message, audit } = await ProposalService.create(req.body, req.files, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message, id });
  }),

  update: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = await ProposalService.update(id, req.body, req.user);
    res.json({ message: 'Proposal updated.' });
  }),

  updateFlags: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = await ProposalService.updateFlags(id, req.body, req.user);
    res.json({ message: 'Flags updated.' });
  }),

  submit: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = await ProposalService.submit(id, req.user);
    res.json({ message: 'Proposal submitted for review.' });
  }),

  changeStage: handle(async (req, res) => {
    res.locals.auditNewValues = await ProposalService.changeStage(proposalId(req), req.body, req.user);
    res.json({ message: 'Status updated.' });
  }),

  remove: handle(async (req, res) => {
    const { alsoDeletedIds, submissionType } = await ProposalService.remove(proposalId(req), req.user);
    if (alsoDeletedIds.length) res.locals.auditNewValues = { also_deleted_ids: alsoDeletedIds };
    const isPaper = submissionType === 'complete_paper';
    const message = alsoDeletedIds.length
      ? `Study deleted: the proposal and its complete paper${!isPaper && alsoDeletedIds.length > 1 ? 's' : ''} were removed.`
      : (isPaper ? 'Complete paper deleted.' : 'Proposal deleted.');
    res.json({ message, also_deleted_ids: alsoDeletedIds });
  }),

  requestUpdate: handle(async (req, res) => {
    res.json(await ProposalService.requestUpdate(proposalId(req), req.body, req.user));
  }),
};

module.exports = ProposalController;
