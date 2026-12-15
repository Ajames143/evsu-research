const proposals = require('../repositories/proposalRepository');
const reviews = require('../repositories/reviewRepository');
const policyRepository = require('../repositories/policyRepository');
const techTransferRepository = require('../repositories/techTransferRepository');
const commercializationRepository = require('../repositories/commercializationRepository');
const NotificationService = require('./notificationService');
const EmailService = require('./emailService');
const ResearchRequirementService = require('./researchRequirementService');
const OrgUnitService = require('./orgUnitService');
const { MAX_AUTHORS } = require('./authorService');
const {
  setSdgs, applyFormOptions, setDostEntries,
} = require('./proposalClassificationService');
const { withTransaction } = require('../data/transaction');
const { validateMagicBytes } = require('../middleware/upload');
const { removeFile } = require('../infrastructure/fileStore');
const reportRepository = require('../repositories/reportRepository');
const { parsePagination, buildMeta } = require('../core/pagination');
const { toId } = require('../core/ids');
const { toWhere, exportFilterLabels } = require('../core/filters');
const { parseTrendGroup, num, round1, percent, toBuckets } = require('../core/analytics');
const { proposalConditions, RESEARCH_STATUS_EXPR, PRESENTED_DRAFT_PROPOSAL, notHearingPresentation, notPaperInReview, HAS_ACCEPTED_PAPER } = require('../domain/proposalFilters');
const { buildProposalsWorkbook, buildProposalsCsv } = require('../infrastructure/reportWorkbook');
const { AppError, BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { presenterProfile, resolveSchoolName, fullName } = require('../domain/presenter');
const { isScoped, scopedInstructorId, isOrgScoped, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const { assertMayReadProposal } = require('./proposalAccess');
const { findInactiveWindow } = require('../utils/callWindow');
const { ensureReferenceCode } = require('../utils/referenceCode');
const { logger } = require('../utils/logger');
const { SUBMISSION_TYPES, STAGE_STATUS, resolveTarget, canTransition } = require('../constants/workflow');
const { implementationStatus } = require('../domain/implementationStatus');
const { reviewSettings, currentRound } = require('../utils/reviewPanel');
const {
  MAX_TITLE_LENGTH, EDITABLE_STATUSES, FACULTY_LOCKED_STAGES, DECISION_ACTIONS,
  sanitize, yesNo, normalizeAuthors, parseList,
} = require('../domain/proposal');

const DOCUMENT_TYPES = ['proposal', 'complete_paper'];
const FUTURE_PLAN_PATHWAYS = new Set([
  'publication', 'policy_utilization', 'conference_presentation', 'technology_transfer',
  'commercialization', 'external_funding', 'community_extension', 'further_research',
]);
const MAX_FUTURE_PLANS_LENGTH = 2000;

function parseFuturePlanPathways(value) {
  if (value === undefined) return undefined;
  let parsed = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value || '[]'); } catch {
      throw new BadRequestError('Ways Forward must be a valid list.');
    }
  }
  if (!Array.isArray(parsed) || parsed.some(item => !FUTURE_PLAN_PATHWAYS.has(item))) {
    throw new BadRequestError('One or more Ways Forward selections are invalid.');
  }
  return JSON.stringify([...new Set(parsed)]);
}

function cleanFuturePlans(value) {
  if (value === undefined) return undefined;
  const cleaned = sanitize(value)?.trim() || null;
  if (cleaned && cleaned.length > MAX_FUTURE_PLANS_LENGTH) {
    throw new BadRequestError(`Future plan details must be ${MAX_FUTURE_PLANS_LENGTH} characters or less.`);
  }
  return cleaned;
}

function cleanEventField(value, label) {
  if (value == null) return null;
  if (typeof value !== 'string') throw new BadRequestError(`${label} must be text.`);
  const cleaned = sanitize(value.trim());
  if (cleaned.length > 500) throw new BadRequestError(`${label} must be 500 characters or less.`);
  return cleaned || null;
}

/**
 * A `YYYY-MM-DD` bound from a date-range filter, or null when absent.
 *
 * Anything else is rejected rather than passed through: MySQL turns a
 * malformed date into NULL, which silently drops every row instead of saying
 * the filter was wrong.
 */
function dateBound(value, field) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestError(`${field} must be a date in YYYY-MM-DD format.`);
  }
  return value;
}

/** The review stages a revision can re-enter directly. */
/** A proposal's complete paper can be started once the proposal is approved. */
const PAPER_START_STAGES = ['approved', 'ongoing', 'completed'];

const RESUMABLE_STAGES = ['research_hearing', 'in_house_review'];
/** A revision sent back after the hearing was marked completed resumes at the hearing itself. */
const resumeStageOf = (stage, submissionType) => (stage === 'review_completed'
  ? (submissionType === 'complete_paper' ? 'in_house_review' : 'research_hearing')
  : stage);

/**
 * What the analytics panel breaks a filtered slice down by. Kept to the
 * questions the research office asks of a slice — where it is in the
 * workflow, where it comes from, what it is about and how it is funded —
 * rather than every filterable field.
 */
const ANALYTICS_BREAKDOWNS = [
  'stage', 'submission_type', 'campus', 'college', 'program', 'academic_rank', 'cluster', 'type_of_research', 'funding_source', 'sdg',
];
const BREAKDOWN_LIMIT = 10;

/** The fields whose values (with counts) populate the filter controls. */
const FILTER_OPTION_FIELDS = [
  'stage', 'submission_type', 'cycle_year', 'campus', 'college', 'department', 'program', 'academic_rank', 'cluster',
  'priority_agenda', 'socioeconomic_objective', 'type_of_research', 'sdg', 'funding_source',
];
const FILTER_OPTION_LIMIT = 200;

const EXPORT_FORMATS = ['xlsx', 'csv'];
const EXPORT_ROW_LIMIT = 5000;

/**
 * Multer has already written the uploads to disk by the time a use case runs,
 * so a request rejected after that point has to clean up after itself.
 */
function discardUploads(files = []) {
  for (const file of files) removeFile(file.path);
}

/** A declared PDF whose bytes say otherwise is refused before anything is stored. */
function assertFilesMatchType(files) {
  for (const file of files) {
    if (validateMagicBytes(file.path, file.mimetype)) continue;
    logger.warn('File upload rejected — magic byte mismatch', {
      filename: file.originalname, mimetype: file.mimetype,
    });
    throw new BadRequestError(`File "${file.originalname}" has invalid content. Upload rejected.`);
  }
}

const MAX_PROPOSAL_AUTHORS = 25;

/**
 * Canonicalize account-backed authors and remove duplicates before insert.
 * Client-supplied names/emails never define an internal identity: the faculty
 * id is resolved back to the active account and its current profile values.
 */
async function canonicalizeAuthors(authors, conn) {
  if (authors.length > MAX_PROPOSAL_AUTHORS) {
    throw new BadRequestError(`A proposal may have at most ${MAX_PROPOSAL_AUTHORS} authors.`);
  }

  const seen = new Set();
  const result = [];
  for (const author of authors) {
    let canonical = { ...author };
    let key;

    if (author.instructor_id) {
      const faculty = await proposals.findActiveFacultyIdentity(author.instructor_id, conn);
      if (!faculty) throw new BadRequestError('One or more selected co-authors do not have an active faculty account.');
      canonical = {
        ...canonical,
        instructor_id: faculty.id,
        name: faculty.name,
        email: faculty.email,
        is_external: 0,
      };
      key = `faculty:${faculty.id}`;
    } else {
      canonical.name = sanitize(author.name)?.trim() || '';
      canonical.email = sanitize(author.email)?.trim() || null;
      canonical.affiliation = sanitize(author.affiliation)?.trim() || null;
      canonical.is_external = 1;
      key = canonical.email
        ? `email:${canonical.email.toLowerCase()}`
        : `external:${canonical.name.toLowerCase()}|${(canonical.affiliation || '').toLowerCase()}`;
    }

    if (!canonical.name || seen.has(key)) continue;
    seen.add(key);
    result.push(canonical);
  }

  return result.map((author, sort_order) => ({ ...author, sort_order }));
}

async function appendDraftAuthors(proposalId, instructorId, rawAuthors, conn) {
  const requested = parseList(rawAuthors).filter(author => author && typeof author.name === 'string' && author.name.trim());
  if (!requested.length) return;
  const existing = await proposals.findAuthors(proposalId, conn);
  const alreadyListed = (author) => existing.some(saved => author.instructor_id
    ? Number(saved.instructor_id) === Number(author.instructor_id)
    : !saved.instructor_id && saved.name?.toLowerCase() === author.name.trim().toLowerCase());
  const additions = requested.filter(author => Number(author.instructor_id) !== Number(instructorId) && !alreadyListed(author));
  const authors = await canonicalizeAuthors(additions.map(author => ({
    instructor_id: author.instructor_id || null,
    name: author.name.trim(),
    email: typeof author.email === 'string' ? author.email.trim() : null,
    affiliation: typeof author.affiliation === 'string' ? author.affiliation.trim() : null,
    author_role: 'co',
  })), conn);
  if (authors.length && existing.length + authors.length > MAX_AUTHORS) {
    throw new BadRequestError(`A proposal may have at most ${MAX_AUTHORS} authors.`);
  }
  let sortOrder = Math.max(-1, ...existing.map(author => Number(author.sort_order))) + 1;
  for (const author of authors) {
    await proposals.insertAuthor(proposalId, { ...author, sort_order: sortOrder++ }, conn);
  }
}

/** A closed or unpublished call window blocks the submission. */
/** A cycle year from a form: blank means none; otherwise a year from 2000 to 2100. */
function parseCycleYear(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new BadRequestError('Cycle year must be a year between 2000 and 2100.');
  }
  return year;
}

async function assertWindowOpen(cycleYear, quarter, submissionType, conn) {
  const inactive = await findInactiveWindow(cycleYear, quarter, submissionType, conn);
  if (inactive) {
    throw new AppError(inactive.message, 422, { payload: { reason: inactive.reason } });
  }
}

/**
 * A rank whose yearly research requirement is already met blocks further
 * hand-ins for that track until the next cycle year.
 *
 * Sits beside the window gate rather than inside findMissingForSubmission()
 * because it is not a missing field the member can go and fill in — nothing
 * about this entry can unblock it, so it is reported as its own refusal with
 * its own message instead of as another key in the `missing` list.
 */
async function assertQuotaAvailable(instructorId, proposalId, cycleYear, submissionType, conn) {
  await ResearchRequirementService.assertSubmissionAllowed(instructorId, {
    cycleYear,
    submissionType,
    excludeProposalId: proposalId,
    conn,
  });
}

/**
 * The "Submit" gate: Record Profile, Quarter, Author, Title, Proposal/Complete
 * Paper file — plus whichever track-specific fields that form stars.
 *
 * Proposals add the Research Hearing fields from the EVSU R&D Proposal
 * Submission form (Presenter, Campus, College, Endorsement PDF). Complete
 * papers add the EVSU In-House Review Submission form's own starred
 * questions: the study's dates and status, Presenter #1 and their DOST
 * Survey answers, Campus/College, Type of Research, Socioeconomic
 * Objective, URDEA agenda and Cluster.
 *
 * Runs inside the caller's transaction so a failed submit can be rolled back
 * without persisting a half-valid record.
 */
async function checkSubmissionReadiness(conn, proposalId) {
  const row = await proposals.findSubmissionReadiness(proposalId, conn);
  if (!row) return { missingFields: ['record'], total: 0 };

  const requirements = {
    profile: row.first_name && row.last_name && row.department_id,
    quarter: row.cycle_year && row.quarter,
    title: row.title?.trim(),
    author: await proposals.countLeadAuthors(proposalId, conn),
    documents: await proposals.countDocumentsOfType(proposalId, row.submission_type, conn),
    presenter_name: row.presenter_name?.trim(),
    presenter_campus: row.presenter_campus?.trim(),
    presenter_college: row.presenter_college?.trim(),
  };

  if (row.submission_type === 'proposal') {
    requirements.endorsement = await proposals.countDocumentsOfType(proposalId, 'endorsement', conn);
  }

  if (row.submission_type === 'complete_paper') {
    requirements.study_dates = row.start_date && row.end_date;
    requirements.study_status = row.is_ongoing_study !== null && row.is_published_study !== null;
    requirements.type_of_research = row.type_of_research?.trim();
    requirements.socioeconomic_objective = row.socioeconomic_objective?.trim();
    requirements.urdea_agenda = row.urdea_agenda?.trim();
    requirements.cluster = row.research_cluster?.trim();

    // Every DOST Survey question is starred for Presenter #1, so a row that
    // exists but was left half-answered is as incomplete as no row at all.
    const presenter = await proposals.findFirstPresenterEntry(proposalId, conn);
    requirements.presenter_details = presenter
      && presenter.qualification && presenter.specialization
      && presenter.age !== null && presenter.sex?.trim()
      && presenter.time_spent_percent !== null && presenter.source_of_funding;
  }

  const checks = Object.keys(requirements);
  return { missingFields: checks.filter(key => !requirements[key]), total: checks.length };
}

async function findMissingForSubmission(conn, proposalId) {
  const { missingFields } = await checkSubmissionReadiness(conn, proposalId);
  return missingFields;
}

/** Refuses a submit that is not ready, naming what is missing. */
function assertReadyToSubmit(missing) {
  if (missing.length) {
    throw new AppError('Proposal is not ready to submit.', 422, { payload: { missing } });
  }
}

/**
 * Email admins/coordinators when a proposal is (re)submitted for review.
 *
 * The in-app notification is handled separately via NotificationService so it
 * respects each recipient's notification preferences.
 */
async function emailManagersOfSubmission(proposalId, instructorId) {
  try {
    const managers = await proposals.findManagerContacts();
    const proposal = await proposals.findTitle(proposalId);
    const proponent = await proposals.findProponentName(instructorId);
    const proposerName = proponent?.full_name || 'An instructor';

    for (const manager of managers) {
      EmailService.newProposalSubmitted({
        toEmail: manager.email,
        toName:  [manager.first_name, manager.last_name].filter(Boolean).join(' '),
        proposerName,
        proposalTitle: proposal?.title || 'Untitled',
        proposalId,
      }).catch(() => {});
    }
  } catch { /* non-fatal */ }
}

/** Everything that happens once a submission enters the review queue. */
async function announceSubmission(proposalId, instructorId, { status, stage }) {
  await NotificationService.notifyReviewersNewSubmission(proposalId);
  await emailManagersOfSubmission(proposalId, instructorId);
  // Live refresh signal for admin/coordinator/director monitoring dashboards.
  NotificationService.emitToMonitors('proposal_updated', { id: proposalId, status, stage });
}

/** Tell newly linked faculty that the shared proposal is now in their account. */
async function notifyTaggedCoAuthors(proposalId, submittingUserId, proposalTitle) {
  try {
    const authorUsers = await proposals.findAuthorUserIds(proposalId);
    const recipientIds = authorUsers
      .map(author => author.user_id)
      .filter(userId => Number(userId) !== Number(submittingUserId));
    if (recipientIds.length === 0) return;

    const title = proposalTitle?.length > 70
      ? `${proposalTitle.slice(0, 70)}…`
      : proposalTitle || 'Untitled proposal';
    await NotificationService.notifyBulk(recipientIds, {
      title: 'Added as Research Co-Author',
      message: `You were tagged as a co-author of “${title}”. You can now view the study and log its progress.`,
      icon: 'fa-user-group',
      link: `/research/${proposalId}`,
      category: 'proposal_updates',
    });
  } catch (err) {
    logger.error('Failed to notify tagged proposal co-authors', { proposalId, error: err.message });
  }
}

const ProposalService = {
  /** One page of proposals matching domain/proposalFilters, scoped to what the user may see. */
  async list(user, query) {
    const pagination = parsePagination(query, { defaultPerPage: 15, maxPerPage: 100 });
    const { conditions, params } = proposalConditions(user, query);
    const where = toWhere(conditions);

    const [total, rows] = await Promise.all([
      proposals.count(where, params),
      proposals.findPage(where, params, pagination),
    ]);

    // Drafts carry how much of the Submit gate they already pass, so the
    // research table can show their progress toward submission. It reuses
    // checkSubmissionReadiness() so the bar and the gate never disagree.
    await Promise.all(rows.filter(row => row.status === 'draft').map(async row => {
      const { missingFields, total: checks } = await checkSubmissionReadiness(undefined, row.id);
      if (checks > 0) row.submission_readiness = { completed: checks - missingFields.length, total: checks };
    }));

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  /**
   * Figures for exactly the slice the list shows — same scope, same filters —
   * so a chart can never count rows the table would not.
   */
  async analytics(user, query) {
    const group = parseTrendGroup(query);

    const { conditions, params } = proposalConditions(user, query);
    const where = toWhere(conditions);

    const [totals, trend, ...breakdowns] = await Promise.all([
      proposals.analyticsTotals(where, params),
      proposals.trend(group, where, params),
      ...ANALYTICS_BREAKDOWNS.map(key => proposals.countsBy(key, where, params, { limit: BREAKDOWN_LIMIT })),
    ]);

    const total = Number(totals.total) || 0;

    return {
      total,
      kpis: [
        { key: 'total',           label: 'Submissions',   value: total },
        { key: 'in_review',       label: 'In review',     value: Number(totals.in_review) || 0 },
        { key: 'approval_rate',   label: 'Approval rate', value: percent(totals.approved, totals.decided), unit: '%' },
        { key: 'completed',       label: 'Completed',     value: Number(totals.completed) || 0 },
        { key: 'overdue',         label: 'Past end date', value: Number(totals.overdue) || 0 },
        { key: 'avg_review_days', label: 'Avg. review',   value: round1(totals.avg_review_days), unit: 'days' },
      ],
      byField: Object.fromEntries(ANALYTICS_BREAKDOWNS.map((key, i) => [key, toBuckets(breakdowns[i])])),
      trend: {
        group,
        points: trend.map(r => ({ period: r.period, count: Number(r.count), sum: num(r.budget) || 0 })),
      },
      numeric: {
        budget: {
          sum: num(totals.budget_sum) || 0,
          avg: round1(totals.budget_avg),
          min: num(totals.budget_min),
          max: num(totals.budget_max),
        },
      },
    };
  },

  /**
   * The values each filter control offers, with how many of the user's
   * visible proposals carry each one. Scoped but unfiltered: an option stays
   * selectable even when the current filters would leave it empty.
   */
  async filterOptions(user) {
    const { conditions, params } = proposalConditions(user, {});
    const where = toWhere(conditions);
    const results = await Promise.all(
      FILTER_OPTION_FIELDS.map(key => proposals.countsBy(key, where, params, { limit: FILTER_OPTION_LIMIT }))
    );
    return Object.fromEntries(FILTER_OPTION_FIELDS.map((key, i) => [key, toBuckets(results[i])]));
  },

  /** The filtered slice as a download: `{ filename, contentType, body }` or a workbook to stream. */
  async export(user, query) {
    const format = query.format || 'xlsx';
    if (!EXPORT_FORMATS.includes(format)) {
      throw new BadRequestError(`format must be one of: ${EXPORT_FORMATS.join(', ')}.`);
    }

    const { conditions, params } = proposalConditions(user, query);
    const rows = await proposals.findForExport(toWhere(conditions), params, EXPORT_ROW_LIMIT);

    if (format === 'csv') {
      return { format, filename: 'proposals.csv', body: buildProposalsCsv(rows, exportFilterLabels(query)) };
    }

    const [totals, byDepartment] = await Promise.all([
      proposals.analyticsTotals(toWhere(conditions), params),
      reportRepository.byDepartment(`AND ${conditions.join(' AND ')}`, params),
    ]);
    const summary = {
      total: Number(totals.total) || 0,
      approval_rate: percent(totals.approved, totals.decided),
      avg_budget: round1(totals.budget_avg),
      avg_duration_days: round1(totals.avg_duration_days),
      avg_review_days: round1(totals.avg_review_days),
      avg_completion_days: round1(totals.avg_completion_days),
    };
    return {
      format,
      filename: 'proposals-report.xlsx',
      workbook: buildProposalsWorkbook({ summary, byDepartment, proposals: rows, filters: exportFilterLabels(query) }),
    };
  },

  /**
   * The presenter roster, each name carrying the campus and college its
   * profile says they belong to.
   *
   * Campus of Presenter and College of Presenter used to be free choices on
   * the form, which let one person be filed under two campuses across two
   * submissions. Answering both from the roster makes the form fill itself in
   * — the author only overrides when a presenter really is presenting from
   * somewhere else.
   *
   * `own` is the same lookup for whoever is asking, for the In-House Review
   * form, which has no presenter dropdown to hang the lookup off.
   */
  async listPresenters(user) {
    const [names, directory, schools] = await Promise.all([
      proposals.presenterNames(),
      proposals.facultyDirectory(),
      OrgUnitService.list('school', {}, {}),
    ]);
    const schoolNames = schools.map(s => s.name);

    const presenters = names.map(row => ({
      ...row,
      ...presenterProfile(row.name, directory, schoolNames),
    }));

    const self = user?.instructor_id
      ? directory.find(f => f.id === user.instructor_id)
      : null;
    const own = self
      ? {
        faculty_id: self.id,
        name: fullName(self),
        // The roster entry for this person, as the Presenter list spells it, so
        // the form can name the author as presenter until someone else is picked.
        presenter_name: presenters.find(p => p.faculty_id === self.id)?.name || null,
        campus: self.campus || null,
        college: resolveSchoolName(self.college, schoolNames),
      }
      : null;

    return { presenters, own };
  },

  /**
   * Every submitted file of one type, alongside the submitter's full faculty
   * profile. Managers see every researcher's files; everyone else is scoped to
   * their own, mirroring list().
   */
  async listDocuments(user, query) {
    const docType = query.type;
    if (!DOCUMENT_TYPES.includes(docType)) {
      throw new BadRequestError('type must be "proposal" or "complete_paper".');
    }

    const pagination = parsePagination(query);

    // A proposal whose own paper is accepted is listed as that paper alone (as on the Research page).
    const conditions = ['rp.deleted_at IS NULL', `NOT (COALESCE(rp.submission_type, 'proposal') = 'proposal' AND ${HAS_ACCEPTED_PAPER})`];
    const params = [];

    if (docType === 'proposal') {
      conditions.push('(pd.doc_type = ? OR (pd.doc_type IS NULL AND (rp.submission_type = "proposal" OR rp.submission_type IS NULL)))');
      // A proposal is not complete until its In-House Review is finished.
      params.push('proposal');
    } else if (docType === 'complete_paper') {
      conditions.push("(pd.doc_type = 'complete_paper' OR (pd.doc_type IS NULL AND rp.submission_type = 'complete_paper'))");
    }

    if (isScoped(user)) {
      const instId = scopedInstructorId(user);
      const userEmail = user?.email?.trim().toLowerCase();
      if (userEmail) {
        conditions.push('(rp.instructor_id = ? OR EXISTS (SELECT 1 FROM submission_authors sa WHERE sa.proposal_id = rp.id AND (sa.instructor_id = ? OR LOWER(sa.email) = ?)))');
        params.push(instId, instId, userEmail);
      } else {
        conditions.push('(rp.instructor_id = ? OR EXISTS (SELECT 1 FROM submission_authors sa WHERE sa.proposal_id = rp.id AND sa.instructor_id = ?))');
        params.push(instId, instId);
      }
    }
    if (isOrgScoped(user)) {
      const org = orgScopeSql(user, 'rp.instructor_id');
      conditions.push(org.sql);
      params.push(...org.params);
    }
    if (query.search) {
      conditions.push('(rp.title LIKE ? OR CONCAT(f.first_name," ",f.last_name) LIKE ? OR pd.file_name LIKE ?)');
      const like = `%${query.search}%`;
      params.push(like, like, like);
    }
    if (query.department) { conditions.push('d.name = ?');    params.push(query.department); }
    // School — the college a department rolls up to, one level above department.
    if (query.college)    { conditions.push('d.college = ?'); params.push(query.college); }
    // Cycle Year and Quarter filters
    const filterYear = query.cycle_year || query.year;
    if (filterYear && filterYear !== 'all') {
      conditions.push('(rp.cycle_year = ? OR (rp.cycle_year IS NULL AND YEAR(rp.created_at) = ?))');
      params.push(filterYear, filterYear);
    }
    if (query.quarter && query.quarter !== 'all') {
      conditions.push('rp.quarter = ?');
      params.push(query.quarter);
    }

    // Date range filter — matches on upload/submission date (pd.created_at) or study period (rp.start_date)
    const dateFrom = dateBound(query.date_from, 'date_from');
    const dateTo   = dateBound(query.date_to, 'date_to');
    if (dateFrom && dateTo) {
      conditions.push('((pd.created_at >= ? AND pd.created_at < DATE_ADD(?, INTERVAL 1 DAY)) OR (rp.start_date IS NOT NULL AND rp.start_date >= ? AND rp.start_date <= ?))');
      params.push(dateFrom, dateTo, dateFrom, dateTo);
    } else if (dateFrom) {
      conditions.push('(pd.created_at >= ? OR (rp.start_date IS NOT NULL AND rp.start_date >= ?))');
      params.push(dateFrom, dateFrom);
    } else if (dateTo) {
      conditions.push('(pd.created_at < DATE_ADD(?, INTERVAL 1 DAY) OR (rp.start_date IS NOT NULL AND rp.start_date <= ?))');
      params.push(dateTo, dateTo);
    }

    // Research track/pathway filter (Ongoing, Tech Transferred, Policies, Commercialized, Published)
    if (query.track && query.track !== 'all') {
      const trackVal = String(query.track).trim();
      const TRACK_MAP = {
        // A complete paper is finished research, never ongoing. An approved
        // proposal is not ongoing yet: it joins once it is marked Ongoing.
        ongoing: `((rp.stage = "ongoing" OR rp.is_ongoing_study = 1 OR ${PRESENTED_DRAFT_PROPOSAL}) AND COALESCE(rp.submission_type, "proposal") <> "complete_paper" AND rp.stage <> "completed" AND rp.status <> "completed" AND COALESCE(rp.progress_percent, 0) < 100 AND NOT ${HAS_ACCEPTED_PAPER})`,
        tech_transfer: '(EXISTS (SELECT 1 FROM tech_transfers tt WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL))',
        policy: '(EXISTS (SELECT 1 FROM research_policy_utilizations rpu WHERE rpu.proposal_id = rp.id AND rpu.deleted_at IS NULL) OR EXISTS (SELECT 1 FROM policies pol WHERE pol.source_proposal_id = rp.id))',
        funding: 'rp.funding_eligible = 1',
        commercialization: '(EXISTS (SELECT 1 FROM commercialization_records cr WHERE cr.proposal_id = rp.id AND cr.deleted_at IS NULL))',
        // A complete paper still in review shows neither pathway yet.
        publication: `(EXISTS (SELECT 1 FROM publications pub WHERE pub.proposal_id = rp.id AND pub.deleted_at IS NULL) AND ${notPaperInReview()})`,
        presentation: `(EXISTS (SELECT 1 FROM dissemination_records dr WHERE dr.proposal_id = rp.id AND dr.type = 'conference_presentation' AND dr.deleted_at IS NULL AND ${notHearingPresentation('dr')}) AND ${notPaperInReview()})`,
      };
      if (TRACK_MAP[trackVal]) {
        conditions.push(TRACK_MAP[trackVal]);
      }
    }

    // Workflow status bucket filter
    if (query.status && query.status !== 'all') {
      const statusVal = String(query.status).trim();
      // The Status the list shows (RESEARCH_STATUS_EXPR) keeps each record in
      // one bucket: a complete paper is Completed, Presented, Published or both, and
      // never also sits under draft, review or not approved.
      const researchStatus = RESEARCH_STATUS_EXPR;
      const STATUS_BUCKET_MAP = {
        draft: `${researchStatus} = 'draft'`,
        submitted: `${researchStatus} = 'submitted'`,
        under_review: `${researchStatus} IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred', 'revision')`,
        approved: `${researchStatus} = 'approved'`,
        ongoing: `${researchStatus} IN ('ongoing', 'suspended')`,
        completed: `${researchStatus} = 'completed'`,
        rejected: `${researchStatus} IN ('rejected', 'terminated')`,
      };
      if (['presented', 'published', 'presented_published'].includes(statusVal)) {
        conditions.push(`${researchStatus} = ?`);
        params.push(statusVal);
      } else if (STATUS_BUCKET_MAP[statusVal]) {
        conditions.push(STATUS_BUCKET_MAP[statusVal]);
      } else {
        conditions.push('(rp.stage = ? OR rp.status = ?)');
        params.push(statusVal, statusVal);
      }
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const total       = await proposals.countDocuments(where, params);
    const rows        = await proposals.findDocumentPage(where, params, pagination);
    const departments = await proposals.departmentNames();
    const colleges    = await proposals.collegeNames();

    // The In-House Review form asks its DOST Survey block once per presenter
    // and once per co-author, so each row carries a list rather than a
    // column. Attached here so the client can render "Presenter #1/#2" with
    // each person's qualification, age, sex and funding lined up.
    const dostEntries = await proposals.findDostEntriesForProposals(rows.map(r => r.proposal_id));
    for (const row of rows) {
      const entries = dostEntries.filter(e => e.proposal_id === row.proposal_id);
      row.presenters      = entries.filter(e => e.entry_role === 'presenter');
      row.co_author_entries = entries.filter(e => e.entry_role === 'co_author');
    }

    return {
      data: rows,
      meta: buildMeta(total, pagination),
      departments: departments.map(r => r.name),
      colleges: colleges.map(r => r.college),
    };
  },

  /** A proposal and everything attached to it. */
  async find(proposalId, user, { includeReadiness = false } = {}) {
    const proposal = await proposals.findDetail(proposalId);
    if (!proposal) throw new NotFoundError('Proposal not found.');
    await assertMayReadProposal(user, proposal);

    const documents    = await proposals.findDocuments(proposalId);
    const authors      = await proposals.findAuthors(proposalId);
    const progress     = await proposals.findProgress(proposalId);
    const reviews      = await proposals.findReviews(proposalId);
    const sdgRows      = await proposals.findSdgs(proposalId);
    const dostRows     = await proposals.findDostEntries(proposalId);
    const optionRows   = await proposals.findSelectedOptions(proposalId);
    const indicators   = await proposals.findIndicators(proposalId);
    const milestones   = await proposals.findMilestones(proposalId);
    const budgetLines  = await proposals.findBudgetLines(proposalId);
    const expenditures = await proposals.findExpenditures(proposalId);
    const ethicsRows   = await proposals.findEthics(proposalId);
    const dissemination = await proposals.findDissemination(proposalId);

    const isPaper = proposal.submission_type === 'complete_paper';
    const includeMissingFields = includeReadiness && EDITABLE_STATUSES.includes(proposal.status);
    const [policyLink, techTransferLink, commercializationLink, readiness] = await Promise.all([
      policyRepository.findByProposal(proposalId),
      techTransferRepository.findLatestByProposal(proposalId),
      commercializationRepository.findLatestByProposal(proposalId),
      isPaper || includeMissingFields ? checkSubmissionReadiness(undefined, proposalId) : undefined,
    ]);
    // A panel member may read research outside their scope; the page uses this
    // to hide the actions the server would refuse them (outcomes, update requests).
    const inScope = await OrgScopeService.covers(user, proposal.instructor_id);
    // The complete paper started from this proposal: once it is submitted, the
    // proposal's stepper follows its In-House Review.
    const linkedPaper = isPaper ? null : await proposals.findLinkedPaper(proposalId);

    return {
      proposal: { ...proposal, implementation_status: implementationStatus(proposal) },
      linked_paper: linkedPaper || null,
      missing_fields: includeMissingFields ? readiness.missingFields : undefined,
      submission_readiness: isPaper && readiness.total > 0
        ? { completed: readiness.total - readiness.missingFields.length, total: readiness.total }
        : undefined,
      documents, authors, progress_updates: progress, reviews,
      sdgs: sdgRows.map(r => r.sdg_number),
      sdg_details: sdgRows,
      form_options: optionRows,
      presenter_entries: dostRows.filter(r => r.entry_role === 'presenter'),
      co_author_entries: dostRows.filter(r => r.entry_role === 'co_author'),
      viewer: { in_scope: inScope },
      indicators, milestones, budget_lines: budgetLines, expenditures,
      ethics: ethicsRows[0] || { proposal_id: proposalId, status: 'not_submitted' },
      dissemination,
      outcome_links: {
        policy: policyLink || null,
        tech_transfer: techTransferLink || null,
        commercialization: commercializationLink || null,
      },
    };
  },

  /**
   * Returns proposals with titles that share significant words with `title`.
   * Used by the submission forms to warn before save/submit.
   *
   * @param {string} title        - the title being typed
   * @param {object} user         - the authenticated user
   * @param {number} [excludeId]  - proposal id to exclude (e.g. when editing)
   */
  async checkSimilar(title, user, excludeId) {
    const { instructor_id: instructorId } = user;
    if (!instructorId) throw new ForbiddenError('Instructor profile required.');
    const trimmed = (title || '').trim();
    if (trimmed.length < 5) return { duplicates: [] };
    const rows = await proposals.findSimilarTitles(trimmed, instructorId, excludeId || null);
    return { duplicates: rows };
  },

  /**
   * Simplified proposal submission — no open call required.
   *
   * Accepts: title, submission_type, cycle_year, quarter, start_date, end_date, venue, host, co_authors (JSON array of
   * { name, instructor_id? } objects), and multipart files under
   * the `documents` field.
   *
   * The record is saved as a draft; the faculty member can open it later
   * in the full editor to complete the call and budget details and formally submit.
   */

  async quickCreate(body, files, user) {
    const { instructor_id: instructorId } = user;
    if (!instructorId) throw new ForbiddenError('Instructor profile required.');

    const documentFiles = files?.documents || [];

    try {
      const title = sanitize(body.title);
      if (!title) throw new BadRequestError('Title is required.');
      const venue = cleanEventField(body.venue, 'Venue');
      const host = cleanEventField(body.host, 'Host');

      const submissionType = SUBMISSION_TYPES.includes(body.submission_type)
        ? body.submission_type
        : 'proposal';

      let quarter = null;
      if (body.quarter != null && body.quarter !== '') {
        quarter = typeof body.quarter === 'string' ? Number(body.quarter) : body.quarter;
        if (!Number.isInteger(quarter) || quarter < 1 || quarter > 4) {
          throw new BadRequestError('Quarter must be between 1 and 4.');
        }
      }

      const cycleYear = parseCycleYear(body.cycle_year) ?? null;

      assertFilesMatchType(documentFiles);

      const result = await withTransaction(async (conn) => {
        const proposalId = await proposals.create({
          instructorId,
          submissionType,
          cycleYear,
          quarter,
          presenterName: null, presenterCampus: null, presenterCollege: null, proponents: null,
          title,
          budget: 0,
          fundingSource: null,
          startDate: body.start_date || null,
          endDate:   body.end_date   || null,
          venue, host,
          researchCluster: null, priorityAgenda: null, socioeconomicObjective: null,
          typeOfResearch: null, urdeaAgenda: null, urdeaTarget: null, urdeaIndicator: null,
          isOngoingStudy: null, isPublishedStudy: null,
          fundingEligible: 0,
          futurePlanPathways: null, futurePlans: null,
        }, conn);

        const owner = await proposals.findOwnerIdentity(instructorId, conn);
        let coAuthors = [];
        try {
          coAuthors = typeof body.co_authors === 'string'
            ? JSON.parse(body.co_authors)
            : (Array.isArray(body.co_authors) ? body.co_authors : []);
        } catch (_) { /* ignore malformed JSON */ }

        const normalizedAuthors = normalizeAuthors(coAuthors.map(ca => ({
          ...ca,
          author_role: 'co',
        })), {
          instructor_id: instructorId,
          name: owner?.name || '',
          email: owner?.email || null,
        });
        const authors = await canonicalizeAuthors(normalizedAuthors, conn);
        for (const author of authors) await proposals.insertAuthor(proposalId, author, conn);

        // Attach uploaded files as proposal documents
        for (const file of documentFiles) {
          await proposals.insertDocument(proposalId, { docType: submissionType, file }, conn);
        }

        return { proposalId, title, submissionType };
      });

      await notifyTaggedCoAuthors(result.proposalId, user.id, result.title);

      return {
        id:      result.proposalId,
        message: 'Draft saved.',
        audit:   { title: result.title, status: 'draft', submission_type: result.submissionType, quarter },
      };
    } catch (err) {
      discardUploads(documentFiles);
      throw err;
    }
  },

  /**
   * Start the complete paper for the faculty member's own approved, ongoing or
   * completed proposal: a saved complete-paper draft carrying the proposal's
   * title, cycle, dates and authors, linked to it as its parent. Starting it a
   * second time opens the paper that already exists instead of a duplicate.
   */
  async startCompletePaper(id, user) {
    const proposalId = toId(id, 'proposal');
    const proposal = await proposals.findLive(proposalId,
      'id, instructor_id, submission_type, stage, title, cycle_year, quarter, start_date, end_date');
    if (!proposal) throw new NotFoundError('Proposal not found.');
    if (!user.instructor_id || user.instructor_id !== proposal.instructor_id) {
      throw new ForbiddenError('Only the proposal\'s owner can start its complete paper.');
    }
    if (proposal.submission_type !== 'proposal') {
      throw new BadRequestError('A complete paper can only be started from a proposal.');
    }
    if (!PAPER_START_STAGES.includes(proposal.stage)) {
      throw new AppError('A complete paper can be started once the proposal is approved.', 409);
    }

    const existing = await proposals.findLinkedPaper(proposalId);
    if (existing) {
      return { id: existing.id, existing: true, message: 'This proposal already has a complete paper.' };
    }

    const result = await withTransaction(async (conn) => {
      // Re-checked under the transaction so a double click cannot make two papers.
      const again = await proposals.findLinkedPaper(proposalId, conn);
      if (again) return { paperId: again.id, existing: true };

      const paperId = await proposals.create({
        instructorId: proposal.instructor_id,
        submissionType: 'complete_paper',
        cycleYear: proposal.cycle_year ?? null,
        quarter: proposal.quarter ?? null,
        presenterName: null, presenterCampus: null, presenterCollege: null, proponents: null,
        title: proposal.title,
        budget: 0,
        fundingSource: null,
        startDate: proposal.start_date || null,
        endDate: proposal.end_date || null,
        venue: null, host: null,
        researchCluster: null, priorityAgenda: null, socioeconomicObjective: null,
        typeOfResearch: null, urdeaAgenda: null, urdeaTarget: null, urdeaIndicator: null,
        isOngoingStudy: null, isPublishedStudy: null,
        fundingEligible: 0,
        futurePlanPathways: null, futurePlans: null,
      }, conn);
      await proposals.setParentProposal(paperId, proposalId, conn);

      const authors = await proposals.findAuthors(proposalId, conn);
      let sortOrder = 0;
      for (const a of authors) {
        await proposals.insertAuthor(paperId, {
          instructor_id: a.instructor_id ?? null,
          name: a.name,
          email: a.email ?? null,
          author_role: a.author_role,
          affiliation: a.affiliation ?? null,
          sort_order: sortOrder++,
          is_external: a.is_external ? 1 : 0,
        }, conn);
      }
      return { paperId, existing: false };
    });

    if (result.existing) {
      return { id: result.paperId, existing: true, message: 'This proposal already has a complete paper.' };
    }
    await notifyTaggedCoAuthors(result.paperId, user.id, proposal.title);
    return {
      id: result.paperId,
      existing: false,
      message: 'Complete paper started.',
      audit: { parent_proposal_id: proposalId, title: proposal.title, status: 'draft', submission_type: 'complete_paper' },
    };
  },

  async updateDraftForm(rawId, body = {}, files, user) {
    const documents = files?.documents || [];
    const endorsement = files?.endorsement?.[0];
    const uploaded = endorsement ? [...documents, endorsement] : documents;
    try {
      const id = toId(rawId);
      const startDate = dateBound(body.start_date, 'Start Date');
      const endDate = dateBound(body.end_date, 'End Date');
      if (startDate && endDate && endDate < startDate) {
        throw new BadRequestError('End Date must be on or after Start Date.');
      }
      if (endorsement && endorsement.mimetype !== 'application/pdf') throw new BadRequestError('The endorsement must be a PDF.');
      assertFilesMatchType(uploaded);
      const summary = body.form_mode === 'summary';
      if (summary && endorsement) throw new BadRequestError('Upload endorsements in the R&D Proposal form.');
      const summaryFields = ['title', 'cycle_year', 'quarter', 'start_date', 'end_date', 'venue', 'host', 'authors'];
      const changes = summary
        ? Object.fromEntries(summaryFields.filter(field => body[field] !== undefined).map(field => [field, body[field]]))
        : body;
      const audit = await this.update(id, changes, user, { documents, endorsement, summary });
      return { id, audit: { ...audit, files_added: uploaded.length } };
    } catch (err) {
      discardUploads(uploaded);
      throw err;
    }
  },

  /**
   * Create a submission, optionally handing it in straight away.

   *
   * The record is always inserted as a draft and the submit gate decides
   * whether to advance it, so a failed submit rolls back without persisting a
   * half-valid submitted record.
   */
  async create(body, files, user) {
    const { instructor_id: instructorId } = user;
    if (!instructorId) throw new ForbiddenError('Instructor profile required.');

    const documentFiles   = files?.documents || [];
    const endorsementFile = files?.endorsement?.[0] || null;
    const allFiles = endorsementFile ? [...documentFiles, endorsementFile] : documentFiles;

    try {
      const title = sanitize(body.title);
      if (!title) throw new BadRequestError('Title is required.');

      const submissionType = SUBMISSION_TYPES.includes(body.submission_type) ? body.submission_type : 'proposal';
      const cycleYear = body.cycle_year ? parseInt(body.cycle_year, 10) : null;
      const quarter   = body.quarter    ? parseInt(body.quarter, 10)    : null;
      if (quarter !== null && (quarter < 1 || quarter > 4)) {
        throw new BadRequestError('Quarter must be between 1 and 4.');
      }

      const budgetNum = parseFloat(body.budget);
      if (body.budget !== undefined && body.budget !== '' && (Number.isNaN(budgetNum) || budgetNum < 0)) {
        throw new BadRequestError('Budget must be a non-negative number.');
      }
      const futurePlanPathways = parseFuturePlanPathways(body.future_plan_pathways) ?? null;
      const futurePlans = cleanFuturePlans(body.future_plans) ?? null;
      const venue = cleanEventField(body.venue, 'Venue');
      const host = cleanEventField(body.host, 'Host');

      // A draft can be saved under any cycle — an old paper in its own year, or
      // ahead of a call. Only handing it in needs the call open, and every
      // submit path checks that again.
      if (body.action !== 'draft') {
        await assertWindowOpen(cycleYear, quarter, submissionType);
      }
      assertFilesMatchType(allFiles);

      const result = await withTransaction(async (conn) => {
        const proposalId = await proposals.create({
          instructorId,
          submissionType,
          cycleYear,
          quarter,
          presenterName:    sanitize(body.presenter_name)?.trim() || null,
          presenterCampus:  sanitize(body.presenter_campus)?.trim() || null,
          presenterCollege: sanitize(body.presenter_college)?.trim() || null,
          proponents:       sanitize(body.proponents)?.trim() || null,
          title,
          budget:         (body.budget !== undefined && body.budget !== '' && !Number.isNaN(budgetNum)) ? budgetNum : 0,
          fundingSource:  body.funding_source || null,
          startDate:      body.start_date || null,
          endDate:        body.end_date || null,
          venue, host,
          // Agenda classifications from the In-House Review form, which asks
          // for each as a plain radio group. The Proposal track answers the
          // same three from the form_options catalogue instead, and its
          // selections land in these columns via syncFormOptionMirrors.
          // `cluster` is what the paper form posts; `research_cluster` is
          // accepted too so an API caller using the column name still works.
          researchCluster:        sanitize(body.cluster ?? body.research_cluster)?.trim() || null,
          priorityAgenda:         sanitize(body.priority_agenda)?.trim() || null,
          socioeconomicObjective: sanitize(body.socioeconomic_objective)?.trim() || null,
          typeOfResearch:  sanitize(body.type_of_research)?.trim() || null,
          urdeaAgenda:     sanitize(body.urdea_agenda)?.trim() || null,
          urdeaTarget:     sanitize(body.urdea_target)?.trim() || null,
          urdeaIndicator:  sanitize(body.urdea_indicator)?.trim() || null,
          isOngoingStudy:   yesNo(body.is_ongoing_study),
          isPublishedStudy: yesNo(body.is_published_study),
          // This is the researcher's own declaration on the complete-paper
          // form, not evidence of an award or an institutional assessment.
          fundingEligible: submissionType === 'complete_paper'
            ? (yesNo(body.funding_eligible) ?? 0)
            : 0,
          futurePlanPathways,
          futurePlans,
        }, conn);

        const owner = await proposals.findOwnerIdentity(instructorId, conn);
        let rawAuthors = body.authors;
        let parsedAuthors = [];
        try {
          parsedAuthors = typeof rawAuthors === 'string' ? JSON.parse(rawAuthors) : (Array.isArray(rawAuthors) ? rawAuthors : []);
        } catch (_) {}

        // If authors array has no co-authors, check co_authors or co_author_entries
        const hasCoAuthors = parsedAuthors.some(a => a && (a.author_role === 'co' || (a.instructor_id && a.instructor_id !== instructorId)));
        if (!hasCoAuthors) {
          let coAuths = [];
          try {
            if (body.co_authors) {
              coAuths = typeof body.co_authors === 'string' ? JSON.parse(body.co_authors) : body.co_authors;
            } else if (body.co_author_entries) {
              coAuths = typeof body.co_author_entries === 'string' ? JSON.parse(body.co_author_entries) : body.co_author_entries;
            }
          } catch (_) {}

          if (Array.isArray(coAuths) && coAuths.length > 0) {
            for (const ca of coAuths) {
              if (!ca?.name?.trim()) continue;
              let instId = ca.instructor_id || null;
              if (!instId) {
                const matchedFaculty = (ca.email ? await proposals.findFacultyByEmail(ca.email.trim(), conn) : null)
                  || await proposals.findFacultyByName(ca.name.trim(), conn);
                if (matchedFaculty && matchedFaculty.id !== instructorId) {
                  instId = matchedFaculty.id;
                }
              }
              parsedAuthors.push({
                instructor_id: instId,
                name: ca.name.trim(),
                email: ca.email || null,
                author_role: 'co',
                affiliation: ca.affiliation || null,
                is_external: instId ? 0 : 1,
              });
            }
          }
        }

        const normalizedAuthors = normalizeAuthors(parsedAuthors, {
          instructor_id: instructorId,
          name: owner?.name || '',
          email: owner?.email || null,
        });
        const authors = await canonicalizeAuthors(normalizedAuthors, conn);
        for (const author of authors) await proposals.insertAuthor(proposalId, author, conn);

        // The multi-select classification lists win when the client sends them;
        // `sdgs` remains the fallback for any caller still posting the old
        // single goal/target/indicator drill-down.
        const appliedFormOptions = await applyFormOptions(conn, proposalId, body);
        if (!appliedFormOptions) await setSdgs(conn, proposalId, body.sdgs);

        if (submissionType === 'complete_paper') {
          await setDostEntries(conn, proposalId, 'presenter', body.presenter_entries);
          await setDostEntries(conn, proposalId, 'co_author', body.co_author_entries);
        }

        for (const file of documentFiles) {
          await proposals.insertDocument(proposalId, { docType: submissionType, file }, conn);
        }
        if (endorsementFile) {
          await proposals.insertDocument(proposalId, { docType: 'endorsement', file: endorsementFile }, conn);
        }

        let status = 'draft';
        if (body.action === 'submit') {
          // Re-checked inside the transaction: the window was open when the
          // request arrived, but a deadline can pass mid-request.
          await assertWindowOpen(cycleYear, quarter, submissionType, conn);
          await assertQuotaAvailable(instructorId, proposalId, cycleYear, submissionType, conn);
          assertReadyToSubmit(await findMissingForSubmission(conn, proposalId));

          await proposals.markSubmitted(proposalId, conn);
          // The cycle is guaranteed known by the gate above, so this is the
          // first moment the submission can be given its citable reference code.
          await ensureReferenceCode(conn, proposalId);
          status = 'submitted';
        }

        return { proposalId, status, title, budget: body.budget, submissionType };
      });

      if (result.status === 'submitted') {
        await announceSubmission(result.proposalId, instructorId, {
          status: result.status, stage: result.status,
        });
      }
      await notifyTaggedCoAuthors(result.proposalId, user.id, result.title);

      return {
        id: result.proposalId,
        message: result.status === 'submitted' ? 'Proposal submitted!' : 'Draft saved.',
        audit: {
          title: result.title,
          status: result.status,
          budget: result.budget,
          submission_type: result.submissionType,
        },
      };
    } catch (err) {
      discardUploads(allFiles);
      throw err;
    }
  },

  /**
   * Update a proposal.
   *
   * Staff and Director are oversight roles: they read proposals, they do not
   * rewrite them — the route's role guard is what keeps them out, because the
   * ownership checks here only apply to faculty.
   */
  async update(proposalId, body, user, draftFiles) {
    const existing = await proposals.findEditable(proposalId);
    if (!existing) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, existing.instructor_id);

    if (user.role === 'faculty') {
      const isLead = existing.instructor_id === user.instructor_id;
      const authorship = isLead ? true : await proposals.findAuthorship(proposalId, user.instructor_id, user.email);
      if (!isLead && !authorship) {
        throw new ForbiddenError('You can only edit your own proposals.');
      }
      if (FACULTY_LOCKED_STAGES.includes(existing.stage)) {
        throw new AppError(['rejected', 'terminated'].includes(existing.stage)
          ? 'This research is closed and can no longer be edited.'
          : 'This research is with ORME for review and can no longer be edited. Ask ORME to return it for revision if something needs to change.', 409);
      }
    }

    const {
      title, budget,
      funding_source, start_date, end_date,
      presenter_name, presenter_campus, presenter_college, proponents,
    } = body;

    // Title is the only narrative field the forms ask for.
    if (typeof title !== 'string' || !title.trim()) throw new BadRequestError('Title is required.');
    if (title.length > MAX_TITLE_LENGTH) {
      throw new BadRequestError(`Title must be ${MAX_TITLE_LENGTH} characters or less.`);
    }

    const budgetNum = parseFloat(budget);
    if (budget !== undefined && budget !== '' && (Number.isNaN(budgetNum) || budgetNum < 0)) {
      throw new BadRequestError('Budget must be a non-negative number.');
    }

    // Cycle/quarter are optional here — editing them doesn't require re-submission.
    const cycleYear = parseCycleYear(body.cycle_year);
    const quarter = body.quarter !== undefined ? (body.quarter === '' || body.quarter == null ? null : Number(body.quarter)) : undefined;
    if (quarter != null && (!Number.isInteger(quarter) || quarter < 1 || quarter > 4)) {
      throw new BadRequestError('Quarter must be between 1 and 4.');
    }

    const setClauses = ['title=?'];
    const setParams = [title.trim()];
    const summaryAudit = draftFiles?.summary ? { title: title.trim() } : null;
    if (!summaryAudit) {
      setClauses.push('budget=?', 'funding_source=?', 'start_date=?', 'end_date=?');
      setParams.push(Number.isNaN(budgetNum) ? 0 : budgetNum, funding_source?.trim() || null,
        start_date || null, end_date || null);
    }
    setClauses.push('updated_at=NOW()');

    const addIfPresent = (field, column, value) => {
      if (body[field] === undefined) return;
      setClauses.push(`${column}=?`);
      setParams.push(value);
      if (summaryAudit) summaryAudit[field] = value;
    };

    if (summaryAudit) {
      addIfPresent('start_date', 'start_date', start_date || null);
      addIfPresent('end_date', 'end_date', end_date || null);
    }
    addIfPresent('cycle_year', 'cycle_year', cycleYear);
    addIfPresent('quarter', 'quarter', quarter);

    addIfPresent('presenter_name',    'presenter_name',    presenter_name?.trim() || null);
    addIfPresent('presenter_campus',  'presenter_campus',  presenter_campus?.trim() || null);
    addIfPresent('presenter_college', 'presenter_college', presenter_college?.trim() || null);
    addIfPresent('proponents',        'proponents',        proponents?.trim() || null);
    addIfPresent('venue',             'venue',             cleanEventField(body.venue, 'Venue'));
    addIfPresent('host',              'host',              cleanEventField(body.host, 'Host'));
    addIfPresent('cluster',                 'research_cluster',        body.cluster?.trim() || null);
    addIfPresent('research_cluster',        'research_cluster',        body.research_cluster?.trim() || null);
    addIfPresent('type_of_research', 'type_of_research', body.type_of_research?.trim() || null);
    addIfPresent('urdea_agenda',     'urdea_agenda',     body.urdea_agenda?.trim() || null);
    addIfPresent('urdea_target',     'urdea_target',     body.urdea_target?.trim() || null);
    addIfPresent('urdea_indicator',  'urdea_indicator',  body.urdea_indicator?.trim() || null);
    addIfPresent('priority_agenda',         'priority_agenda',         body.priority_agenda?.trim() || null);
    addIfPresent('socioeconomic_objective', 'socioeconomic_objective', body.socioeconomic_objective?.trim() || null);
    addIfPresent('is_ongoing_study',   'is_ongoing_study',   yesNo(body.is_ongoing_study));
    addIfPresent('is_published_study', 'is_published_study', yesNo(body.is_published_study));
    if (draftFiles && existing.submission_type === 'complete_paper') {
      addIfPresent('funding_eligible', 'funding_eligible', yesNo(body.funding_eligible) ?? 0);
    }
    addIfPresent('future_plan_pathways', 'future_plan_pathways', parseFuturePlanPathways(body.future_plan_pathways));
    addIfPresent('future_plans', 'future_plans', cleanFuturePlans(body.future_plans));

    await withTransaction(async (conn) => {
      if (draftFiles) {
        const draft = await proposals.findDraftForUpdate(proposalId, conn);
        if (!draft) throw new NotFoundError('Proposal not found.');
        if (!EDITABLE_STATUSES.includes(draft.status)) throw new AppError('Only drafts and revisions can be edited from the submission form.', 409);
        if (draftFiles.documents.length) {
          const count = await proposals.countDocumentsOfType(proposalId, draft.submission_type, conn);
          if (count + draftFiles.documents.length > 5) throw new BadRequestError('A draft can have up to 5 research files.');
        }
        for (const file of draftFiles.documents) {
          await proposals.insertDocument(proposalId, { docType: draft.submission_type, file }, conn);
        }
        if (draftFiles.endorsement) {
          if (draft.submission_type !== 'proposal') throw new BadRequestError('Endorsements apply to R&D proposals.');
          await proposals.insertDocument(proposalId, { docType: 'endorsement', file: draftFiles.endorsement }, conn);
        }
        if (draft.instructor_id === user.instructor_id) {
          await appendDraftAuthors(proposalId, draft.instructor_id, body.authors, conn);
        }
      }
      await proposals.update(proposalId, setClauses, setParams, conn);
      // Runs after the UPDATE above so the mirrors it rewrites (see
      // syncFormOptionMirrors) aren't clobbered by the legacy
      // research_cluster / priority_agenda / socioeconomic_objective values
      // this request may also have carried.
      const appliedFormOptions = await applyFormOptions(conn, proposalId, body);
      if (!appliedFormOptions && body.sdgs !== undefined) await setSdgs(conn, proposalId, body.sdgs);
      if (body.presenter_entries !== undefined) await setDostEntries(conn, proposalId, 'presenter', body.presenter_entries);
      if (body.co_author_entries !== undefined) await setDostEntries(conn, proposalId, 'co_author', body.co_author_entries);
    });

    const editorName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || 'Author';
    if (typeof NotificationService.notifyAdminProposalUpdate === 'function') {
      NotificationService.notifyAdminProposalUpdate(proposalId, {
        editorName,
        proposalTitle: title.trim(),
        editorUserId: user.id,
      }).catch(err => {
        logger.error('Failed to dispatch proposal update notification', { proposalId, error: err.message });
      });
    }

    return summaryAudit || {
      title: title.trim(),
      budget: Number.isNaN(budgetNum) ? 0 : budgetNum,
      funding_source: funding_source?.trim() || null,
      start_date: start_date || null,
      end_date: end_date || null,
    };
  },

  /**
   * Request a progress update from the research team (lead author and co-authors).
   * Available to admins and coordinators.
   */
  async requestUpdate(proposalId, body, user) {
    const proposal = await proposals.findDetail(proposalId);
    if (!proposal) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, proposal.instructor_id);

    const isCompleted = proposal.stage === 'completed' ||
      proposal.status === 'completed' ||
      proposal.submission_type === 'complete_paper' ||
      Number(proposal.progress_percent) >= 100;
    if (isCompleted) {
      throw new BadRequestError('This research is already complete. Update requests are only for active research proposals.');
    }
    // A draft may be asked (a presented draft is Ongoing); a closed proposal may not.
    if (['rejected', 'terminated'].includes(proposal.stage)) {
      throw new BadRequestError('This proposal is closed. Update requests are only for active research proposals.');
    }

    const authorUsers = await proposals.findAuthorUserIds(proposalId);
    if (!authorUsers || authorUsers.length === 0) {
      throw new BadRequestError('No linked faculty user accounts found for this proposal.');
    }

    const senderName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || 'Admin';
    const message = body?.message?.trim() || 'Kindly update the research progress and milestones for this study.';

    await NotificationService.notifyAuthorsProgressUpdateRequest(proposalId, {
      senderName,
      proposalTitle: proposal.title,
      customMessage: message,
      authorUserIds: authorUsers.map(a => a.user_id),
    });

    return {
      message: `Update request sent to ${authorUsers.map(a => a.name).join(', ')}.`,
      recipients: authorUsers.map(a => a.name),
    };
  },

  /**
   * Set the forward-looking "research potential" tags — funding-eligible,
   * tech-transfer potential, commercialization potential. Independent
   * metadata, not a workflow stage, exactly like is_ongoing_study /
   * is_published_study already are: never routed through canTransition.
   *
   * A partial PATCH (unlike the full-edit PUT above) — only the flags present
   * in the body are touched, so a caller can flip a single toggle without
   * resending the others.
   *
   * Admin, coordinator, and director may tag proposals within their scope.
   * Faculty may tag proposals they own or are listed as an author on.
   */
  async updateFlags(proposalId, body, user) {
    const existing = await proposals.findEditable(proposalId);
    if (!existing) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, existing.instructor_id);

    if (user.role === 'faculty' && existing.instructor_id !== user.instructor_id) {
      const authorship = await proposals.findAuthorship(proposalId, user.instructor_id, user.email);
      if (!authorship) throw new ForbiddenError('You can only tag your own proposals.');
    }

    const isCompleted = existing.stage === 'completed' ||
      existing.status === 'completed' ||
      Number(existing.progress_percent) >= 100;
    const addsResearchOutput = [
      'tech_transfer_potential',
      'commercialization_potential',
      'is_published_study',
    ].some(field => body[field] !== undefined && yesNo(body[field]) === 1);

    if (addsResearchOutput && !isCompleted) {
      throw new BadRequestError('Research output can only be recorded after the proposal is accepted as completed research.');
    }

    const setClauses = ['updated_at=NOW()'];
    const setParams = [];
    const applied = {};

    const addIfPresent = (field, column, value) => {
      if (body[field] === undefined) return;
      setClauses.push(`${column}=?`);
      setParams.push(value);
      applied[field] = value;
    };

    addIfPresent('funding_eligible',              'funding_eligible',              yesNo(body.funding_eligible) ?? 0);
    addIfPresent('tech_transfer_potential',        'tech_transfer_potential',        yesNo(body.tech_transfer_potential) ?? 0);
    addIfPresent('commercialization_potential',    'commercialization_potential',    yesNo(body.commercialization_potential) ?? 0);
    addIfPresent('is_published_study',            'is_published_study',            yesNo(body.is_published_study) ?? 0);

    if (setClauses.length === 1) throw new BadRequestError('No flags provided.');

    await proposals.update(proposalId, setClauses, setParams);

    return applied;
  },

  /**
   * (Re)submit a draft or revision-requested proposal. This is the only way a
   * proposal moves out of 'draft'/'revision' back into the review queue.
   */
  async submit(proposalId, user) {
    const outcome = await withTransaction(async (conn) => {
      const existing = await proposals.findDraftForUpdate(proposalId, conn);
      if (!existing) throw new NotFoundError('Proposal not found.');
      const isLead = existing.instructor_id === user.instructor_id;
      const authorship = isLead ? true : await proposals.findAuthorship(proposalId, user.instructor_id, user.email);
      if (!isLead && !authorship) {
        throw new ForbiddenError('You can only submit your own proposals.');
      }
      if (!EDITABLE_STATUSES.includes(existing.status)) {
        throw new AppError(`Proposal cannot be submitted while status is "${existing.status}".`, 409);
      }

      // Same gate as create() — a draft started while the call was running
      // can't be handed in once that window has closed, and a draft left over
      // from a window that was never published can't be handed in at all.
      await assertWindowOpen(existing.cycle_year, existing.quarter, existing.submission_type, conn);
      // Only a first hand-in is capped. A revision coming back is the same
      // entry returning — it spent its slot when it was first submitted, and
      // gating it again would lock a member out of the very revision the
      // reviewer asked them for.
      if (existing.status === 'draft') {
        await assertQuotaAvailable(user.instructor_id, proposalId, existing.cycle_year, existing.submission_type, conn);
      }
      assertReadyToSubmit(await findMissingForSubmission(conn, proposalId));

      // A revision sent back mid-hearing re-enters that same review stage, so
      // the reviewer picks it up where they left off instead of having to press
      // Start Review a second time. Anything else (a fresh draft, or a revision
      // requested before a hearing was ever convened) lands on 'submitted'.
      let stage = 'submitted';
      if (existing.stage === 'revision') {
        const lastRevise = await proposals.findLastRevisionStage(proposalId, conn);
        const from = resumeStageOf(lastRevise?.stage, existing.submission_type);
        if (RESUMABLE_STAGES.includes(from) && canTransition(existing.submission_type, 'revision', from)) {
          stage = from;
        }
      }
      const status = STAGE_STATUS[stage];

      await proposals.applySubmission(proposalId, { status, stage }, conn);
      // No-op for a resubmitted revision, which already carries the code it was
      // first numbered with — a submission keeps one identity across the loop.
      await ensureReferenceCode(conn, proposalId);

      return { status, stage };
    });

    await announceSubmission(proposalId, user.instructor_id, outcome);
    return outcome;
  },

  /**
   * Advance a proposal's workflow stage.
   *
   * Every move is checked against the transition table in constants/workflow.js
   * — 'completed' can only be reached from 'ongoing', and the review stage an
   * action resolves to (Research Hearing vs In-House Review) depends on the
   * proposal's submission_type.
   */
  async changeStage(proposalId, { action, comments }, user) {
    // A proponent may start their own approved project — nothing else. Every
    // review decision stays with the coordinator / admin.
    const byProponent = user.role === 'faculty';
    if (byProponent && action !== 'ongoing') {
      throw new ForbiddenError('Only a coordinator or admin can make this change.');
    }

    const outcome = await withTransaction(async (conn) => {
      const proposal = await proposals.findStage(proposalId, conn);
      if (!proposal) throw new NotFoundError('Proposal not found.');
      if (byProponent && (!user.instructor_id || Number(user.instructor_id) !== Number(proposal.instructor_id))) {
        throw new ForbiddenError('Only the lead author can mark this proposal as ongoing.');
      }
      await OrgScopeService.assertCovers(user, proposal.instructor_id);

      const targetStage = resolveTarget(action, proposal.submission_type);
      if (!targetStage) throw new BadRequestError('Invalid action.');
      // ORME may accept a saved complete paper as completed research without a
      // call or an in-house review in the system: research already reviewed
      // outside it. Only admin (ORME) may skip the review this way.
      const directAccept = action === 'approve' && proposal.submission_type === 'complete_paper' && proposal.stage === 'draft';
      if (directAccept && user.role !== 'admin') {
        throw new ForbiddenError('Only ORME can accept a saved complete paper directly.');
      }
      if (!directAccept && !canTransition(proposal.submission_type, proposal.stage, targetStage)) {
        throw new AppError(`Cannot move from "${proposal.stage}" to "${targetStage}".`, 409);
      }
      // A proposal is not complete until its In-House Review is finished: its
      // accepted complete paper completes the study, never a status change here.
      if (targetStage === 'completed' && (proposal.submission_type || 'proposal') === 'proposal') {
        throw new AppError('A proposal is completed when its complete paper passes the In-House Review.', 409);
      }

      // Quorum: mirror the gate that POST /reviews/:id/decision enforces.
      // Only meaningful once a hearing has been convened — a proposal at
      // 'submitted' has no panel yet, so no minimum applies.
      // Unlike the panel-decision endpoint, this path does not accept an
      // override_reason; overriding quorum requires the explicit decision form.
      // Quorum gates the outcome, not marking the hearing completed.
      if (['research_hearing', 'in_house_review', 'review_completed'].includes(proposal.stage) && action !== 'complete_review') {
        const settings = await reviewSettings(conn);
        if (settings.minReviewers > 0) {
          const panelStage = resumeStageOf(proposal.stage, proposal.submission_type);
          const round = await currentRound(proposalId, panelStage, conn);
          const submitted = await reviews.countSubmittedInRound(
            proposalId, panelStage, round, conn,
          );
          if (submitted < settings.minReviewers) {
            throw new AppError(
              `${submitted} of ${settings.minReviewers} required reviews have been filed.`,
              409,
              { payload: { reason: 'quorum', submitted_count: submitted, min_reviewers: settings.minReviewers } },
            );
          }
        }
      }

      const status      = STAGE_STATUS[targetStage];
      const approvedAt  = action === 'approve'   ? new Date() : null;
      const completedAt = targetStage === 'completed' ? new Date() : null;

      if (DECISION_ACTIONS.includes(action)) {
        await proposals.recordDecision({
          proposalId,
          reviewerId: user.id,
          action,
          stage: proposal.stage,
          comments: comments || (directAccept ? 'Accepted directly by ORME as completed research.' : `${action} by coordinator`),
        }, conn);
      }

      await proposals.applyStageChange(proposalId, {
        status, stage: targetStage, approvedAt, completedAt,
      }, conn);

      return { status, stage: targetStage };
    });

    // Live refresh signal for admin/coordinator/director monitoring dashboards.
    NotificationService.emitToMonitors('proposal_updated', {
      id: proposalId, status: outcome.status, stage: outcome.stage,
    });

    const proponent = await proposals.findProponentContact(proposalId);
    // No need to tell the proponent about a change they just made themselves.
    if (proponent && Number(proponent.user_id) !== Number(user.id)) {
      // In-app notification (respects the instructor's notification prefs).
      await NotificationService.notifyProposalStatusChange(proposalId, action);
      // Email is non-blocking: a mail failure must not fail the stage change.
      EmailService.proposalStatusChanged({
        toEmail: proponent.email,
        toName:  proponent.full_name,
        proposalTitle: proponent.title,
        proposalId,
        status: outcome.status,
      }).catch(() => {});
    }

    return { ...outcome, action };
  },

  /**
   * Delete a record. A proposal and the complete paper started from it are one
   * study once ORME accepts the paper, so one delete removes both:
   *  - deleting a proposal also deletes its linked complete papers;
   *  - deleting an accepted paper also deletes the proposal it completes.
   * A paper not yet accepted (a saved draft) is deleted alone, so an ongoing
   * project is not lost with it.
   */
  async remove(proposalId, user) {
    const existing = await proposals.findLive(proposalId, 'id, instructor_id, submission_type, stage, status, parent_proposal_id');
    if (!existing) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, existing.instructor_id);

    const alsoDelete = [];
    if (existing.submission_type === 'complete_paper') {
      const accepted = existing.stage === 'completed' || existing.status === 'completed';
      if (accepted && existing.parent_proposal_id) {
        const parent = await proposals.findLive(existing.parent_proposal_id, 'id, instructor_id, submission_type');
        if (parent && parent.submission_type === 'proposal') alsoDelete.push(parent);
      }
    } else {
      alsoDelete.push(...await proposals.findLinkedPaperIds(proposalId));
    }
    for (const record of alsoDelete) await OrgScopeService.assertCovers(user, record.instructor_id);

    // The study's research outputs go with it, or they would linger in the output lists.
    await withTransaction(async (conn) => {
      for (const id of [proposalId, ...alsoDelete.map(record => record.id)]) {
        await proposals.softDelete(id, conn);
        await proposals.softDeleteOutputs(id, conn);
      }
    });
    return { alsoDeletedIds: alsoDelete.map(record => record.id), submissionType: existing.submission_type };
  },

  findMissingForSubmission,
  checkSubmissionReadiness,
};

module.exports = ProposalService;
