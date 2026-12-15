const verifications = require('../repositories/verificationRepository');
const proposals = require('../repositories/proposalRepository');
const evaluations = require('../repositories/researchEvaluationRepository');
const categories = require('../repositories/categoryRepository');
const notifications = require('./notificationService');
const { checkSubmissionReadiness } = require('./proposalService');
const { withTransaction } = require('../data/transaction');
const { assertMayReadProposal } = require('./proposalAccess');
const { isFinishedPaper } = require('../domain/proposalFilters');
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = require('../core/AppError');
const {
  RESULTS, TEXT_MAX, EDIT_WINDOW_HOURS, canEditEvaluation, needsFollowUp, followUpState, toDateString,
} = require('../domain/evaluationFollowUp');

const today = () => toDateString(new Date());

/** Evaluation history with each entry's follow-up state worked out. */
async function historyWithState(id) {
  const day = today();
  return (await evaluations.findHistory(id)).map((entry, index) => ({
    ...entry,
    follow_up_due: toDateString(entry.follow_up_due),
    follow_up_state: followUpState(entry, day),
    is_latest: index === 0,
  }));
}

async function isAuthor(user, projectId, project, conn) {
  return project.author_user_id === user.id
    || Boolean(await proposals.findAuthorship(projectId, user.instructor_id ?? null, user.email, conn));
}

function cleanText(value, label) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > TEXT_MAX) throw new BadRequestError(`Enter ${label} of 1 to 2,000 characters.`);
  return text;
}

async function getProject(id, user) {
  const project = await proposals.findDetail(id);
  if (!project) throw new NotFoundError('Research project not found.');

  const [documents, progress, history, outputs, authors, projectCategories, reviewCount, readiness] = await Promise.all([
    proposals.findDocuments(id),
    proposals.findProgress(id),
    historyWithState(id).then(rows => rows.map(entry => ({ ...entry, can_edit: canEditEvaluation(entry, user) }))),
    verifications.findProjectOutputs(id),
    proposals.findAuthors(id),
    categories.findByProposal(id),
    proposals.countReviews(id),
    project.submission_type === 'complete_paper' ? checkSubmissionReadiness(undefined, id) : null,
  ]);

  const {
    title, reference_code, first_name, last_name, department, stage,
    status, submission_type, progress_percent, cycle_year, start_date, end_date, completed_at, monitoring_campus,
    quarter, venue, host, submitted_at, instructor_id, display_stage,
  } = project;
  // A presented or published complete paper shows as such, at 100%, in the officer's view.
  const finishedPaper = submission_type === 'complete_paper' && ['presented', 'published'].includes(display_stage);
  // Completed, presented or published complete papers are not evaluated (evaluate refuses them).
  const evaluable = !isFinishedPaper(project);
  return {
    id, title, reference_code, first_name, last_name, department, stage: display_stage || stage, stored_stage: stage,
    status, submission_type, progress_percent: finishedPaper ? 100 : progress_percent, cycle_year, documents, progress, history, outputs,
    start_date, end_date, completed_at, campus: monitoring_campus,
    quarter, venue, host, submitted_at, faculty_id: instructor_id,
    review_count: Number(reviewCount),
    evaluable,
    submission_readiness: readiness?.total
      ? { completed: readiness.total - readiness.missingFields.length, total: readiness.total }
      : undefined,
    authors: authors.map(({ name, author_role, affiliation }) => ({ name, author_role, affiliation })),
    coResearchers: authors.filter(author => author.author_role === 'co').map(author => author.name),
    categories: projectCategories.map(category => category.name),
  };
}

/** Checks an evaluation's fields; shared by recording and correcting one. */
function validateEvaluation(body) {
  const result = body?.result;
  const findings = typeof body?.findings === 'string' ? body.findings.trim() : '';
  if (!RESULTS.includes(result)) throw new BadRequestError('Choose a compliance finding.');
  if (!findings || findings.length > TEXT_MAX) {
    throw new BadRequestError('Enter findings of 1 to 2,000 characters.');
  }
  let followUpDue = null;
  if (needsFollowUp(result)) {
    followUpDue = typeof body?.follow_up_due === 'string' ? body.follow_up_due.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(followUpDue) || Number.isNaN(Date.parse(followUpDue))) {
      throw new BadRequestError('Set a follow-up due date for this finding.');
    }
    if (followUpDue < today()) throw new BadRequestError('The follow-up due date cannot be in the past.');
  }
  return { result, findings, followUpDue };
}

async function evaluate(id, body, user) {
  const { result, findings, followUpDue } = validateEvaluation(body);

  const { evaluation, authorId, title } = await withTransaction(async (conn) => {
    const current = await proposals.findProgressStateForUpdate(id, conn);
    if (!current) throw new NotFoundError('Research project not found.');

    const project = await proposals.findDetail(id, conn);
    if (!project) throw new NotFoundError('Research project not found.');
    if (await isAuthor(user, id, project, conn)) {
      throw new ForbiddenError('You cannot evaluate research you authored.');
    }
    if (isFinishedPaper(project)) {
      throw new BadRequestError('This complete paper is already completed; it is not evaluated.');
    }

    const evaluationId = await evaluations.addEvaluation(id, user.id, result, findings, followUpDue, conn);
    return {
      evaluation: { id: evaluationId, result, findings, follow_up_due: followUpDue },
      authorId: project.author_user_id, title: project.title,
    };
  });
  if (authorId) {
    await notifications.notify({
      userId: authorId,
      title: followUpDue ? 'Research monitoring: follow-up needed' : 'Research monitoring feedback',
      message: followUpDue
        ? `"${title}": ${findings} Respond by ${followUpDue}.`
        : `"${title}": ${findings}`,
      icon: followUpDue ? 'fa-flag' : 'fa-comment', link: `/research/${id}?tab=evaluations`,
    });
  }
  return evaluation;
}

/**
 * The evaluations of one research record, for anyone who may read the record:
 * the researcher sees the officer's findings on their own research page.
 */
async function listForProposal(id, user) {
  const project = await proposals.findDetail(id);
  if (!project) throw new NotFoundError('Research project not found.');
  await assertMayReadProposal(user, project);
  const history = await historyWithState(id);
  const author = await isAuthor(user, id, project);
  return {
    evaluations: history.map(({ evaluator_id: _evaluatorId, ...entry }) => ({
      ...entry,
      // Only the latest unresolved follow-up can be answered, and only by an author.
      can_respond: author && entry.is_latest && ['open', 'overdue', 'responded'].includes(entry.follow_up_state),
    })),
  };
}

/**
 * The officer corrects an evaluation they recorded, within EDIT_WINDOW_HOURS
 * and before the researcher answers it. The audit log keeps the old values.
 */
async function editEvaluation(id, evaluationId, body, user) {
  const { result, findings, followUpDue } = validateEvaluation(body);
  const { before, authorId, title } = await withTransaction(async (conn) => {
    const project = await proposals.findDetail(id, conn);
    if (!project) throw new NotFoundError('Research project not found.');
    const current = await evaluations.findForUpdate(id, evaluationId, conn);
    if (!current) throw new NotFoundError('Evaluation not found.');
    if (current.evaluator_id !== user.id) throw new ForbiddenError('Only the officer who recorded this evaluation can correct it.');
    if (current.responded_at || current.resolved_at) {
      throw new ConflictError('The researcher has already responded, so this evaluation can no longer be changed. Record a new evaluation instead.');
    }
    if (!canEditEvaluation(current, user)) {
      throw new ConflictError(`Evaluations can only be corrected within ${EDIT_WINDOW_HOURS} hours of saving. Record a new evaluation instead.`);
    }
    const { affectedRows } = await evaluations.updateEvaluation(evaluationId, result, findings, followUpDue, conn);
    if (!affectedRows) throw new ConflictError('This evaluation changed. Refresh the page.');
    return { before: current, authorId: project.author_user_id, title: project.title };
  });
  if (authorId) {
    await notifications.notify({
      userId: authorId, title: 'Research monitoring evaluation corrected',
      message: followUpDue ? `${title}: ${findings} Respond by ${followUpDue}.` : `${title}: ${findings}`,
      icon: 'fa-pen', link: `/research/${id}?tab=evaluations`,
    });
  }
  return {
    oldValues: { result: before.result, findings: before.findings, follow_up_due: toDateString(before.follow_up_due) },
    newValues: { result, findings, follow_up_due: followUpDue },
  };
}

/** Load the latest evaluation and check it is the one being acted on and still open. */
async function openFollowUp(id, evaluationId, conn) {
  const latest = await evaluations.findLatestForUpdate(id, conn);
  if (!latest || latest.id !== evaluationId) {
    throw new ConflictError('Only the latest evaluation can be followed up. Refresh the page.');
  }
  if (!needsFollowUp(latest.result)) throw new BadRequestError('This evaluation did not ask for a follow-up.');
  if (latest.resolved_at) throw new ConflictError('This follow-up has already been resolved.');
  return latest;
}

/** The researcher answers the officer's latest follow-up. */
async function respond(id, evaluationId, body, user) {
  const response = cleanText(body?.response, 'a response');
  const { evaluatorId, title } = await withTransaction(async (conn) => {
    const project = await proposals.findDetail(id, conn);
    if (!project) throw new NotFoundError('Research project not found.');
    if (!await isAuthor(user, id, project, conn)) {
      throw new ForbiddenError('Only an author of this research can respond to its evaluation.');
    }
    const latest = await openFollowUp(id, evaluationId, conn);
    await evaluations.saveResponse(evaluationId, user.id, response, conn);
    return { evaluatorId: latest.evaluator_id, title: project.title };
  });
  await notifications.notify({
    userId: evaluatorId, title: 'Researcher responded to your follow-up',
    message: `${title}: ${response}`,
    icon: 'fa-reply', link: `/monitoring/projects/${id}#evaluation-${evaluationId}`,
  });
  return { id: evaluationId, faculty_response: response };
}

/** The officer closes the latest follow-up, with an optional note to the researcher. */
async function resolve(id, evaluationId, body, user) {
  const note = typeof body?.note === 'string' ? body.note.trim() : '';
  if (note.length > TEXT_MAX) throw new BadRequestError('Keep the resolution note to 2,000 characters.');
  const { authorId, title } = await withTransaction(async (conn) => {
    const project = await proposals.findDetail(id, conn);
    if (!project) throw new NotFoundError('Research project not found.');
    if (await isAuthor(user, id, project, conn)) {
      throw new ForbiddenError('You cannot resolve a follow-up on research you authored.');
    }
    await openFollowUp(id, evaluationId, conn);
    await evaluations.resolve(evaluationId, user.id, note || null, conn);
    return { authorId: project.author_user_id, title: project.title };
  });
  if (authorId) {
    await notifications.notify({
      userId: authorId, title: 'Monitoring follow-up resolved',
      message: note ? `${title}: ${note}` : `${title}: the M&E Officer closed the follow-up.`,
      icon: 'fa-circle-check', link: `/research/${id}?tab=evaluations`,
    });
  }
  return { id: evaluationId, resolution_note: note || null };
}

module.exports = { getProject, evaluate, editEvaluation, listForProposal, respond, resolve };
