const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');
const evaluations = require('../services/researchEvaluationService');
const ProposalService = require('../services/proposalService');
const monitoring = require('../services/monitoringService');
const monitoringRepository = require('../repositories/monitoringRepository');
const evaluationRepository = require('../repositories/researchEvaluationRepository');
const verificationRepository = require('../repositories/verificationRepository');
const verification = require('../services/verificationService');
const faculty = require('../repositories/facultyRepository');
const ExcelJS = require('exceljs');
const { toDateString } = require('../domain/evaluationFollowUp');

const FINDING_LABELS = { compliant: 'Compliant', needs_follow_up: 'Needs follow-up', non_compliant: 'Non-compliant' };
const FOLLOW_UP_LABELS = { open: 'Open', overdue: 'Overdue', responded: 'Responded', resolved: 'Resolved' };

const dashboard = handle(async (_req, res) => {
  const [projects, facultyCount, verificationCounts, accomplishments, upcoming, recent, activity,
    followUps, followUpCounts] =
    await Promise.all([
      monitoring.summary({}),
      faculty.count('WHERE u.id IS NULL OR u.deleted_at IS NULL', []),
      verification.counts(),
      verificationRepository.verifiedByLocation(),
      monitoringRepository.recentProjects({ deadlines: true }),
      monitoringRepository.recentProjects(),
      evaluationRepository.recentEvaluations(),
      evaluationRepository.openFollowUps(),
      evaluationRepository.followUpCounts(),
    ]);
  res.json({ projects, facultyCount: Number(facultyCount), verificationCounts,
    accomplishments, upcoming, recent, activity, followUps,
    followUpCounts: Object.fromEntries(Object.entries(followUpCounts || {}).map(([key, value]) => [key, Number(value || 0)])) });
});

const exportProjects = handle(async (req, res) => {
  const rows = await monitoring.reportRows(req.query);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Research monitoring');
  sheet.columns = [
    ['Reference code', 'reference_code', 20], ['Title', 'title', 60], ['Researcher', 'researcher', 30],
    ['Campus', 'campus', 20], ['Department', 'department', 25], ['Stage', 'stage', 22],
    ['Progress (%)', 'progress_percent', 15], ['Cycle year', 'cycle_year', 14],
    ['Target completion', 'end_date', 20], ['Completed', 'completed_at', 24],
    ['Latest finding', 'latest_finding', 20], ['Follow-up', 'follow_up_state', 14], ['Follow-up due', 'follow_up_due', 16],
  ].map(([header, key, width]) => ({ header, key, width }));
  for (const row of rows) {
    sheet.addRow({
      ...row,
      researcher: [row.first_name, row.last_name].join(' '),
      stage: row.display_stage || row.stage,
      latest_finding: FINDING_LABELS[row.latest_finding] || '',
      follow_up_state: FOLLOW_UP_LABELS[row.follow_up_state] || '',
      follow_up_due: toDateString(row.follow_up_due) || '',
    });
  }
  sheet.getRow(1).font = { bold: true };
  res.attachment('research-monitoring.xlsx');
  res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
});

const getProject = handle(async (req, res) => {
  res.json(await evaluations.getProject(toId(req.params.id), req.user));
});

const addEvaluation = handle(async (req, res) => {
  const evaluation = await evaluations.evaluate(toId(req.params.id), req.body, req.user);
  res.locals.auditNewValues = evaluation;
  res.status(201).json(evaluation);
});

const resolveFollowUp = handle(async (req, res) => {
  const result = await evaluations.resolve(toId(req.params.id), toId(req.params.evaluationId), req.body, req.user);
  res.locals.auditNewValues = result;
  res.json(result);
});

const editEvaluation = handle(async (req, res) => {
  const { oldValues, newValues } = await evaluations.editEvaluation(
    toId(req.params.id), toId(req.params.evaluationId), req.body, req.user,
  );
  res.locals.auditOldValues = oldValues;
  res.locals.auditNewValues = newValues;
  res.json(newValues);
});

/** The same progress-update request admins and coordinators send from the research page. */
const requestUpdate = handle(async (req, res) => {
  res.json(await ProposalService.requestUpdate(toId(req.params.id), req.body, req.user));
});

module.exports = { getProject, addEvaluation, editEvaluation, resolveFollowUp, requestUpdate, dashboard, exportProjects };
