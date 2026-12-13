const verifications = require('../repositories/verificationRepository');
const proposals = require('../repositories/proposalRepository');
const evaluations = require('../repositories/researchEvaluationRepository');
const categories = require('../repositories/categoryRepository');
const notifications = require('./notificationService');
const { withTransaction } = require('../data/transaction');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');

const RESULTS = ['compliant', 'needs_follow_up', 'non_compliant'];

async function getProject(id) {
  const project = await proposals.findDetail(id);
  if (!project) throw new NotFoundError('Research project not found.');

  const [documents, progress, history, outputs, authors, projectCategories] = await Promise.all([
    proposals.findDocuments(id),
    proposals.findProgress(id),
    evaluations.findHistory(id),
    verifications.findProjectOutputs(id),
    proposals.findAuthors(id),
    categories.findByProposal(id),
  ]);

  const {
    title, reference_code, first_name, last_name, department, stage,
    status, submission_type, progress_percent, cycle_year, start_date, end_date, completed_at, monitoring_campus,
  } = project;
  return {
    id, title, reference_code, first_name, last_name, department, stage,
    status, submission_type, progress_percent, cycle_year, documents, progress, history, outputs,
    start_date, end_date, completed_at, campus: monitoring_campus,
    coResearchers: authors.filter(author => author.author_role === 'co').map(author => author.name),
    categories: projectCategories.map(category => category.name),
  };
}

async function evaluate(id, body, user) {
  const result = body?.result;
  const findings = typeof body?.findings === 'string' ? body.findings.trim() : '';
  if (!RESULTS.includes(result)) throw new BadRequestError('Choose a compliance finding.');
  if (!findings || findings.length > 2000) {
    throw new BadRequestError('Enter findings of 1 to 2,000 characters.');
  }

  const { evaluation, authorId, title } = await withTransaction(async (conn) => {
    const current = await proposals.findProgressStateForUpdate(id, conn);
    if (!current) throw new NotFoundError('Research project not found.');

    const project = await proposals.findDetail(id, conn);
    if (!project) throw new NotFoundError('Research project not found.');
    if (project.author_user_id === user.id
        || await proposals.findAuthorship(id, user.instructor_id ?? null, user.email, conn)) {
      throw new ForbiddenError('You cannot evaluate research you authored.');
    }

    const evaluationId = await evaluations.addEvaluation(id, user.id, result, findings, conn);
    return { evaluation: { id: evaluationId, result, findings }, authorId: project.author_user_id, title: project.title };
  });
  if (authorId) {
    await notifications.notify({
      userId: authorId, title: 'Research monitoring feedback', message: `"${title}": ${findings}`,
      icon: 'fa-comment', link: `/research/${id}`,
    });
  }
  return evaluation;
}

module.exports = { getProject, evaluate };
