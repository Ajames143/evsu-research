const proposals = require('../repositories/proposalRepository');
const reviews = require('../repositories/reviewRepository');
const policyRepository = require('../repositories/policyRepository');
const techTransferRepository = require('../repositories/techTransferRepository');
const commercializationRepository = require('../repositories/commercializationRepository');
const NotificationService = require('./notificationService');
const EmailService = require('./emailService');
const ResearchRequirementService = require('./researchRequirementService');
const OrgUnitService = require('./orgUnitService');
const {
  setSdgs, applyFormOptions, setDostEntries,
} = require('./proposalClassificationService');
const { withTransaction } = require('../data/transaction');
const { validateMagicBytes } = require('../middleware/upload');
const { removeFile } = require('../infrastructure/fileStore');
const reportRepository = require('../repositories/reportRepository');
const { parsePagination, buildMeta } = require('../core/pagination');
const { toWhere, exportFilterLabels } = require('../core/filters');
const { parseTrendGroup, num, round1, percent, toBuckets } = require('../core/analytics');
const { proposalConditions } = require('../domain/proposalFilters');
const { buildProposalsWorkbook, buildProposalsCsv } = require('../infrastructure/reportWorkbook');
const { AppError, BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { presenterProfile, resolveSchoolName, fullName } = require('../domain/presenter');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const { findInactiveWindow } = require('../utils/callWindow');
const { ensureReferenceCode } = require('../utils/referenceCode');
const { logger } = require('../utils/logger');
const { SUBMISSION_TYPES, STAGE_STATUS, resolveTarget, canTransition } = require('../constants/workflow');
const { implementationStatus } = require('../domain/implementationStatus');
const { reviewSettings, currentRound } = require('../utils/reviewPanel');
const {
  MAX_TITLE_LENGTH, EDITABLE_STATUSES, DECISION_ACTIONS,
  sanitize, yesNo, normalizeAuthors,
} = require('../domain/proposal');

const DOCUMENT_TYPES = ['proposal', 'complete_paper'];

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

/** A closed or unpublished call window blocks the submission. */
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
 * without persisting a half-valid record. Returns the missing requirement keys
 * (empty = ready to submit).
 */
async function findMissingForSubmission(conn, proposalId) {
  const row = await proposals.findSubmissionReadiness(proposalId, conn);
  if (!row) return ['record'];

  const missing = [];
  if (!row.first_name || !row.last_name || !row.department_id) missing.push('profile');
  if (!row.cycle_year || !row.quarter) missing.push('quarter');
  if (!row.title?.trim()) missing.push('title');

  if (!await proposals.countLeadAuthors(proposalId, conn)) missing.push('author');
  if (!await proposals.countDocumentsOfType(proposalId, row.submission_type, conn)) missing.push('documents');

  // Both forms star the presenter and where they are from.
  if (!row.presenter_name?.trim())    missing.push('presenter_name');
  if (!row.presenter_campus?.trim())  missing.push('presenter_campus');
  if (!row.presenter_college?.trim()) missing.push('presenter_college');

  if (row.submission_type === 'proposal') {
    if (!await proposals.countDocumentsOfType(proposalId, 'endorsement', conn)) missing.push('endorsement');
  }

  if (row.submission_type === 'complete_paper') {
    if (!row.start_date || !row.end_date) missing.push('study_dates');
    if (row.is_ongoing_study === null || row.is_published_study === null) missing.push('study_status');
    if (!row.type_of_research?.trim())        missing.push('type_of_research');
    if (!row.socioeconomic_objective?.trim()) missing.push('socioeconomic_objective');
    if (!row.urdea_agenda?.trim())            missing.push('urdea_agenda');
    if (!row.research_cluster?.trim())        missing.push('cluster');

    // Every DOST Survey question is starred for Presenter #1, so a row that
    // exists but was left half-answered is as incomplete as no row at all.
    const presenter = await proposals.findFirstPresenterEntry(proposalId, conn);
    const answered = presenter
      && presenter.qualification && presenter.specialization
      && presenter.age !== null && presenter.sex?.trim()
      && presenter.time_spent_percent !== null && presenter.source_of_funding;
    if (!answered) missing.push('presenter_details');
  }

  return missing;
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

    const conditions = ['rp.deleted_at IS NULL'];
    const params = [];

    if (docType === 'proposal') {
      conditions.push('(pd.doc_type = ? OR (pd.doc_type IS NULL AND (rp.submission_type = "proposal" OR rp.submission_type IS NULL)))');
      conditions.push("rp.stage <> 'completed' AND rp.status <> 'completed' AND COALESCE(rp.progress_percent, 0) < 100");
      params.push('proposal');
    } else if (docType === 'complete_paper') {
      conditions.push("(pd.doc_type = 'complete_paper' OR (pd.doc_type = 'proposal' AND (rp.stage = 'completed' OR rp.status = 'completed' OR rp.progress_percent >= 100)) OR (pd.doc_type IS NULL AND (rp.submission_type = 'complete_paper' OR rp.stage = 'completed' OR rp.status = 'completed' OR rp.progress_percent >= 100)))");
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
        ongoing: '((rp.stage IN ("approved", "ongoing") OR rp.is_ongoing_study = 1) AND rp.stage <> "completed" AND rp.status <> "completed" AND COALESCE(rp.progress_percent, 0) < 100)',
        tech_transfer: '(rp.tech_transfer_potential = 1 OR EXISTS (SELECT 1 FROM tech_transfers tt WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL))',
        policy: '(EXISTS (SELECT 1 FROM research_policy_utilizations rpu WHERE rpu.proposal_id = rp.id AND rpu.deleted_at IS NULL) OR EXISTS (SELECT 1 FROM policies pol WHERE pol.source_proposal_id = rp.id))',
        commercialization: '(rp.commercialization_potential = 1 OR EXISTS (SELECT 1 FROM commercialization_records cr WHERE cr.proposal_id = rp.id AND cr.deleted_at IS NULL))',
        publication: '(rp.is_published_study = 1 OR EXISTS (SELECT 1 FROM publications pub WHERE pub.proposal_id = rp.id))',
      };
      if (TRACK_MAP[trackVal]) {
        conditions.push(TRACK_MAP[trackVal]);
      }
    }

    // Workflow status bucket filter
    if (query.status && query.status !== 'all') {
      const statusVal = String(query.status).trim();
      const STATUS_BUCKET_MAP = {
        draft: 'rp.stage = "draft"',
        submitted: 'rp.stage = "submitted"',
        under_review: 'rp.stage IN ("research_hearing", "in_house_review", "review_completed", "deferred", "revision")',
        ongoing: 'rp.stage IN ("approved", "ongoing", "suspended")',
        completed: 'rp.stage = "completed"',
        rejected: 'rp.stage IN ("rejected", "terminated")',
      };
      if (STATUS_BUCKET_MAP[statusVal]) {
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
  async find(proposalId, user) {
    const proposal = await proposals.findDetail(proposalId);
    if (!proposal) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, proposal.instructor_id);

    // Faculty may only view their own proposals, or ones they are a listed
    // author on.
    if (user.role === 'faculty' && proposal.instructor_id !== user.instructor_id) {
      const authorship = await proposals.findAuthorship(proposalId, user.instructor_id, user.email);
      if (!authorship) throw new ForbiddenError('Access denied.');
    }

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

    const [policyLink, techTransferLink, commercializationLink] = await Promise.all([
      policyRepository.findByProposal(proposalId),
      techTransferRepository.findLatestByProposal(proposalId),
      commercializationRepository.findLatestByProposal(proposalId),
    ]);

    return {
      proposal: { ...proposal, implementation_status: implementationStatus(proposal) },
      documents, authors, progress_updates: progress, reviews,
      sdgs: sdgRows.map(r => r.sdg_number),
      sdg_details: sdgRows,
      form_options: optionRows,
      presenter_entries: dostRows.filter(r => r.entry_role === 'presenter'),
      co_author_entries: dostRows.filter(r => r.entry_role === 'co_author'),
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
   * Accepts: title, start_date, end_date, co_authors (JSON array of
   * { name, instructor_id? } objects), and multipart files under
   * the `documents` field.
   *
   * The record is saved as a draft; the faculty member can open it later
   * in the full editor to fill in cycle/quarter/budget and formally submit.
   */

  async quickCreate(body, files, user) {
    const { instructor_id: instructorId } = user;
    if (!instructorId) throw new ForbiddenError('Instructor profile required.');

    const documentFiles = files?.documents || [];

    try {
      const title = sanitize(body.title);
      if (!title) throw new BadRequestError('Title is required.');

      const submissionType = SUBMISSION_TYPES.includes(body.submission_type)
        ? body.submission_type
        : 'proposal';

      assertFilesMatchType(documentFiles);

      const result = await withTransaction(async (conn) => {
        const proposalId = await proposals.create({
          instructorId,
          submissionType,
          cycleYear:   null,
          quarter:     null,
          presenterName: null, presenterCampus: null, presenterCollege: null, proponents: null,
          title,
          budget: 0,
          fundingSource: null,
          startDate: body.start_date || null,
          endDate:   body.end_date   || null,
          researchCluster: null, priorityAgenda: null, socioeconomicObjective: null,
          typeOfResearch: null, urdeaAgenda: null, urdeaTarget: null, urdeaIndicator: null,
          isOngoingStudy: null, isPublishedStudy: null,
        }, conn);

        // Lead author = the submitting faculty member
        const owner = await proposals.findOwnerIdentity(instructorId, conn);
        await proposals.insertAuthor(proposalId, {
          instructor_id: instructorId,
          name:          owner?.name || '',
          email:         owner?.email || null,
          author_role:   'lead',
          affiliation:   null,
          sort_order:    0,
          is_external:   false,
        }, conn);

        // Co-authors: parse from JSON string or array
        let coAuthors = [];
        try {
          coAuthors = typeof body.co_authors === 'string'
            ? JSON.parse(body.co_authors)
            : (Array.isArray(body.co_authors) ? body.co_authors : []);
        } catch (_) { /* ignore malformed JSON */ }

        for (let i = 0; i < coAuthors.length; i++) {
          const ca = coAuthors[i];
          if (!ca?.name?.trim()) continue;
          await proposals.insertAuthor(proposalId, {
            instructor_id: ca.instructor_id || null,
            name:          sanitize(ca.name).trim(),
            email:         ca.email || null,
            author_role:   'co',
            affiliation:   ca.affiliation ? sanitize(ca.affiliation).trim() : null,
            sort_order:    i + 1,
            is_external:   !ca.instructor_id,
          }, conn);
        }

        // Attach uploaded files as proposal documents
        for (const file of documentFiles) {
          await proposals.insertDocument(proposalId, { docType: submissionType, file }, conn);
        }

        return { proposalId, title, submissionType };
      });

      return {
        id:      result.proposalId,
        message: 'Draft saved.',
        audit:   { title: result.title, status: 'draft', submission_type: result.submissionType },
      };
    } catch (err) {
      discardUploads(documentFiles);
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

      // The submission form only opens while a call is actually running, so an
      // entry can't be started for a window the RMEC hasn't published or has
      // already closed. Checked here as well as on the client because the
      // client's copy of the calendar is only a hint.
      await assertWindowOpen(cycleYear, quarter, submissionType);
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

        const authors = normalizeAuthors(parsedAuthors, {
          instructor_id: instructorId,
          name: owner?.name || '',
          email: owner?.email || null,
        });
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
  async update(proposalId, body, user) {
    const existing = await proposals.findEditable(proposalId);
    if (!existing) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, existing.instructor_id);

    if (user.role === 'faculty') {
      const isLead = existing.instructor_id === user.instructor_id;
      const authorship = isLead ? true : await proposals.findAuthorship(proposalId, user.instructor_id, user.email);
      if (!isLead && !authorship) {
        throw new ForbiddenError('You can only edit your own proposals.');
      }
      if (!EDITABLE_STATUSES.includes(existing.status)) {
        throw new AppError(`Proposal cannot be edited while status is "${existing.status}".`, 409);
      }
    }

    const {
      title, budget,
      funding_source, start_date, end_date,
      presenter_name, presenter_campus, presenter_college, proponents,
    } = body;

    // Title is the only narrative field the forms ask for.
    if (!title?.trim()) throw new BadRequestError('Title is required.');
    if (title.length > MAX_TITLE_LENGTH) {
      throw new BadRequestError(`Title must be ${MAX_TITLE_LENGTH} characters or less.`);
    }

    const budgetNum = parseFloat(budget);
    if (budget !== undefined && budget !== '' && (Number.isNaN(budgetNum) || budgetNum < 0)) {
      throw new BadRequestError('Budget must be a non-negative number.');
    }

    // Cycle/quarter are optional here — editing them doesn't require re-submission.
    const cycleYear = body.cycle_year !== undefined ? (body.cycle_year ? parseInt(body.cycle_year, 10) : null) : undefined;
    const quarter   = body.quarter    !== undefined ? (body.quarter    ? parseInt(body.quarter, 10)    : null) : undefined;
    if (quarter != null && (quarter < 1 || quarter > 4)) {
      throw new BadRequestError('Quarter must be between 1 and 4.');
    }

    const setClauses = [
      'title=?',
      'budget=?', 'funding_source=?', 'start_date=?', 'end_date=?', 'updated_at=NOW()',
    ];
    const setParams = [
      title.trim(),
      Number.isNaN(budgetNum) ? 0 : budgetNum, funding_source?.trim() || null,
      start_date || null, end_date || null,
    ];

    const addIfPresent = (field, column, value) => {
      if (body[field] === undefined) return;
      setClauses.push(`${column}=?`);
      setParams.push(value);
    };

    if (cycleYear !== undefined) { setClauses.push('cycle_year=?'); setParams.push(cycleYear); }
    if (quarter   !== undefined) { setClauses.push('quarter=?');    setParams.push(quarter); }

    addIfPresent('presenter_name',    'presenter_name',    presenter_name?.trim() || null);
    addIfPresent('presenter_campus',  'presenter_campus',  presenter_campus?.trim() || null);
    addIfPresent('presenter_college', 'presenter_college', presenter_college?.trim() || null);
    addIfPresent('proponents',        'proponents',        proponents?.trim() || null);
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

    await withTransaction(async (conn) => {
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

    return {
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

    const isCompleted = proposal.stage === 'completed' ||
      proposal.status === 'completed' ||
      proposal.submission_type === 'complete_paper' ||
      Number(proposal.progress_percent) >= 100;
    if (isCompleted) {
      throw new BadRequestError('This research is already complete. Update requests are only for active research proposals.');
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
   * Staff is excluded at the route's role guard. Admin/coordinator/director
   * may tag any proposal; a faculty user may only tag their own or one they
   * are a listed author on, mirroring find()'s ownership check.
   */
  async updateFlags(proposalId, body, user) {
    const existing = await proposals.findEditable(proposalId);
    if (!existing) throw new NotFoundError('Proposal not found.');

    if (user.role === 'faculty' && existing.instructor_id !== user.instructor_id) {
      const authorship = await proposals.findAuthorship(proposalId, user.instructor_id, user.email);
      if (!authorship) throw new ForbiddenError('You can only tag your own proposals.');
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
      const existing = await proposals.findForSubmit(proposalId, conn);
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
    const outcome = await withTransaction(async (conn) => {
      const proposal = await proposals.findStage(proposalId, conn);
      if (!proposal) throw new NotFoundError('Proposal not found.');
      await OrgScopeService.assertCovers(user, proposal.instructor_id);

      const targetStage = resolveTarget(action, proposal.submission_type);
      if (!targetStage) throw new BadRequestError('Invalid action.');
      if (!canTransition(proposal.submission_type, proposal.stage, targetStage)) {
        throw new AppError(`Cannot move from "${proposal.stage}" to "${targetStage}".`, 409);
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
          comments: comments || `${action} by coordinator`,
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
    if (proponent) {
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

  async remove(proposalId, user) {
    const existing = await proposals.findEditable(proposalId);
    if (!existing) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, existing.instructor_id);
    return proposals.softDelete(proposalId);
  },

  findMissingForSubmission,
};

module.exports = ProposalService;
