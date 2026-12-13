const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');
const evaluations = require('../services/researchEvaluationService');
const monitoring = require('../services/monitoringService');
const monitoringRepository = require('../repositories/monitoringRepository');
const evaluationRepository = require('../repositories/researchEvaluationRepository');
const verificationRepository = require('../repositories/verificationRepository');
const verification = require('../services/verificationService');
const faculty = require('../repositories/facultyRepository');
const ExcelJS = require('exceljs');

const dashboard = handle(async (_req, res) => {
  const [projects, facultyCount, verificationCounts, pending, accomplishments, upcoming, recent, activity] =
    await Promise.all([
      monitoring.summary({}),
      faculty.count('WHERE u.id IS NULL OR u.deleted_at IS NULL', []),
      verification.counts(),
      verification.list({ per_page: 5 }),
      verificationRepository.verifiedByLocation(),
      monitoringRepository.recentProjects({ deadlines: true }),
      monitoringRepository.recentProjects(),
      evaluationRepository.recentEvaluations(),
    ]);
  res.json({ projects, facultyCount: Number(facultyCount), verificationCounts, pending: pending.data,
    accomplishments, upcoming, recent, activity });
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
  ].map(([header, key, width]) => ({ header, key, width }));
  for (const row of rows) sheet.addRow({ ...row, researcher: [row.first_name, row.last_name].join(' ') });
  sheet.getRow(1).font = { bold: true };
  res.attachment('research-monitoring.xlsx');
  res.send(Buffer.from(await workbook.xlsx.writeBuffer()));
});

const getProject = handle(async (req, res) => {
  res.json(await evaluations.getProject(toId(req.params.id)));
});

const addEvaluation = handle(async (req, res) => {
  const evaluation = await evaluations.evaluate(toId(req.params.id), req.body, req.user);
  res.locals.auditNewValues = evaluation;
  res.status(201).json(evaluation);
});

module.exports = { getProject, addEvaluation, dashboard, exportProjects };
