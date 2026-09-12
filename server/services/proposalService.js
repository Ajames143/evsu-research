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
const { parsePagination, buildMeta } = require('../core/pagination');
const { AppError, BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { presenterProfile, resolveSchoolName, fullName } = require('../domain/presenter');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { findInactiveWindow } = require('../utils/callWindow');
const { ensureReferenceCode } = require('../utils/referenceCode');
const { logger } = require('../utils/logger');
const { SUBMISSION_TYPES, STAGE_STATUS, resolveTarget, canTransition } = require('../constants/workflow');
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

/**
 * The 5 DOST Survey funding categories a presenter's funding is already
 * drawn from (proposal_dost_entries.source_of_funding). Mirrors
 * FUNDING_SOURCE_LABELS on the client — an allowlist so `?funding_source=`
 * can only ever select one of these EXISTS branches, never arbitrary SQL.
 */
const FUNDING_SOURCE_KEYS = ['institution', 'other_gov', 'private', 'foreign', 'other_sources'];

/**
 * Forward-looking potential tags a coordinator/director/faculty-owner can set
 * on a proposal (`updateFlags` below) — independent of funding already
 * received above, and independent of workflow stage. Allowlist for
 * `?tags=` so the query only ever ORs together known boolean columns.
 */
const TAG_COLUMNS = {
  funding_eligible: 'rp.funding_eligible',
  tech_transfer_potential: 'rp.tech_transfer_potential',
  commercialization_potential: 'rp.commercialization_potential',
};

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
  async list(user, query) {
    const pagination = parsePagination(query, { defaultPerPage: 15, maxPerPage: 100 });

    const conditions = ['rp.deleted_at IS NULL'];
    const params = [];

    if (isScoped(user)) {
      conditions.push('rp.instructor_id = ?');
      params.push(scopedInstructorId(user));
    }

    if (query.stage) {
      // Supports a single stage or a comma-separated list (the "All" chip on
      // the client means "all stages with a visible chip", not literally every
      // stage in the table).
      const stages = query.stage.split(',').map(s => s.trim()).filter(Boolean);
      if (stages.length === 1) {
        conditions.push('rp.stage = ?');
        params.push(stages[0]);
      } else if (stages.length > 1) {
        conditions.push(`rp.stage IN (${stages.map(() => '?').join(',')})`);
        params.push(...stages);
      }
    } else if (query.status) {
      // "pending_review" maps to submitted — proposals waiting to be picked up.
      conditions.push('rp.status = ?');
      params.push(query.status === 'pending_review' ? 'submitted' : query.status);
    }

    if (query.submission_type) { conditions.push('rp.submission_type = ?'); params.push(query.submission_type); }
    if (query.cycle_year)      { conditions.push('rp.cycle_year = ?');      params.push(query.cycle_year); }
    if (query.quarter)         { conditions.push('rp.quarter = ?');         params.push(query.quarter); }
    if (query.search)          { conditions.push('rp.title LIKE ?');        params.push(`%${query.search}%`); }
    if (query.department)      { conditions.push('d.name = ?');             params.push(query.department); }
    // School — the college a department rolls up to, one level above department.
    if (query.college)         { conditions.push('d.college = ?');          params.push(query.college); }

    // Submission date range, both bounds inclusive. Drafts have no
    // submitted_at, so they fall back to when the record was created — the
    // same date the list itself shows in its Submitted column.
    const dateFrom = dateBound(query.date_from, 'date_from');
    const dateTo   = dateBound(query.date_to, 'date_to');
    if (dateFrom) {
      conditions.push('COALESCE(rp.submitted_at, rp.created_at) >= ?');
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push('COALESCE(rp.submitted_at, rp.created_at) < DATE_ADD(?, INTERVAL 1 DAY)');
      params.push(dateTo);
    }

    // Funding already received, per the DOST survey — validated against the
    // 5 known keys rather than trusted blind, even though it's parameterized,
    // since it's chosen to select which EXISTS clause to run.
    if (query.funding_source && FUNDING_SOURCE_KEYS.includes(query.funding_source)) {
      conditions.push('EXISTS (SELECT 1 FROM proposal_dost_entries pde WHERE pde.proposal_id = rp.id AND pde.source_of_funding = ?)');
      params.push(query.funding_source);
    }

    // Forward-looking potential tags (funding_eligible / tech_transfer_potential /
    // commercialization_potential) — independent metadata, not a workflow stage.
    if (query.tags) {
      const tagCols = query.tags.split(',').map(t => TAG_COLUMNS[t.trim()]).filter(Boolean);
      if (tagCols.length) conditions.push(`(${tagCols.map(c => `${c} = 1`).join(' OR ')})`);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const total = await proposals.count(where, params);
    const rows  = await proposals.findPage(where, params, pagination);

    // Chip counts are unfiltered, but still scoped by role.
    const chipParams = [];
    let chipWhere = 'WHERE rp.deleted_at IS NULL';
    if (isScoped(user)) {
      chipWhere += ' AND rp.instructor_id = ?';
      chipParams.push(scopedInstructorId(user));
    }

    const statusCounts = await proposals.countsByStatus(chipWhere, chipParams);
    const stageCounts  = await proposals.countsByStage(chipWhere, chipParams);
    const departments  = await proposals.departmentNames();
    const colleges     = await proposals.collegeNames();

    return {
      data: rows,
      meta: buildMeta(total, pagination),
      status_counts: statusCounts,
      stage_counts: stageCounts,
      departments: departments.map(r => r.name),
      colleges: colleges.map(r => r.college),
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

    const conditions = ['pd.doc_type = ?', 'rp.deleted_at IS NULL'];
    const params = [docType];

    if (isScoped(user)) {
      conditions.push('rp.instructor_id = ?');
      params.push(scopedInstructorId(user));
    }
    if (query.search) {
      conditions.push('(rp.title LIKE ? OR CONCAT(f.first_name," ",f.last_name) LIKE ? OR pd.file_name LIKE ?)');
      const like = `%${query.search}%`;
      params.push(like, like, like);
    }
    if (query.department) { conditions.push('d.name = ?');    params.push(query.department); }
    // School — the college a department rolls up to, one level above department.
    if (query.college)    { conditions.push('d.college = ?'); params.push(query.college); }
    // The call cycle the file was filed against. The track is already fixed by
    // `type` above, since a submission's documents carry its own doc_type.
    if (query.cycle_year) { conditions.push('rp.cycle_year = ?'); params.push(query.cycle_year); }
    if (query.quarter)    { conditions.push('rp.quarter = ?');    params.push(query.quarter); }

    // Upload date range, both bounds inclusive — the date this page's
    // Submitted column shows, which for a file is when it was uploaded.
    const dateFrom = dateBound(query.date_from, 'date_from');
    const dateTo   = dateBound(query.date_to, 'date_to');
    if (dateFrom) { conditions.push('pd.created_at >= ?'); params.push(dateFrom); }
    if (dateTo)   { conditions.push('pd.created_at < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(dateTo); }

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

    // Faculty may only view their own proposals, or ones they are a listed
    // author on.
    if (user.role === 'faculty' && proposal.instructor_id !== user.instructor_id) {
      const authorship = await proposals.findAuthorship(proposalId, user.instructor_id);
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
      proposal, documents, authors, progress_updates: progress, reviews,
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
        const authors = normalizeAuthors(body.authors, {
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

    if (user.role === 'faculty') {
      if (existing.instructor_id !== user.instructor_id) {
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

    return {
      title: title.trim(),
      budget: Number.isNaN(budgetNum) ? 0 : budgetNum,
      funding_source: funding_source?.trim() || null,
      start_date: start_date || null,
      end_date: end_date || null,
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
      const authorship = await proposals.findAuthorship(proposalId, user.instructor_id);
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
      if (existing.instructor_id !== user.instructor_id) {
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
        const from = lastRevise?.stage;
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
      if (proposal.stage === 'research_hearing' || proposal.stage === 'in_house_review') {
        const settings = await reviewSettings(conn);
        if (settings.minReviewers > 0) {
          const round = await currentRound(proposalId, proposal.stage, conn);
          const submitted = await reviews.countSubmittedInRound(
            proposalId, proposal.stage, round, conn,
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
      const completedAt = action === 'completed' ? new Date() : null;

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

  remove(proposalId) {
    return proposals.softDelete(proposalId);
  },

  findMissingForSubmission,
};

module.exports = ProposalService;
