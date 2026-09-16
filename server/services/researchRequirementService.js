const requirements = require('../repositories/researchRequirementRepository');
const { withTransaction } = require('../data/transaction');
const { ACADEMIC_RANKS } = require('../constants/workflow');
const { AppError, BadRequestError, NotFoundError } = require('../core/AppError');
const ComplianceExemptionService = require('./complianceExemptionService');
const { periodWindow, evaluate } = require('../domain/compliance');

/** A rank with no saved row yet reads as "no threshold set" rather than being omitted. */
function defaultRow(academic_rank) {
  return {
    academic_rank,
    min_proposals: 0,
    min_publications: 0,
    min_completed_papers: 0,
    updated_at: null,
  };
}

/**
 * Which rank threshold caps which submission track. The two submission types
 * this system accepts — 'proposal' (Research Hearing) and 'complete_paper'
 * (In-House Review) — map onto the editor's first and third columns; the
 * second, min_publications, belongs to the publications module and is not
 * part of the submit path.
 */
const QUOTA_FIELDS = {
  proposal:       { min: 'min_proposals',        used: 'used_proposals',       label: 'research proposal' },
  complete_paper: { min: 'min_completed_papers', used: 'used_complete_papers', label: 'complete paper' },
};

function isNonNegativeInt(v) {
  return Number.isInteger(v) && v >= 0;
}

/**
 * Builds the optional rank/department/college/campus (and, for a single-faculty
 * lookup, id) filter.
 *
 * Rank is validated against its constant list because it is a closed set.
 * Department, college and campus are free text held in the roster, so an
 * unknown value simply matches nothing rather than being an error — campus in
 * particular has drifted from CAMPUS_OPTIONS (see the repository's
 * distinctCampuses), and validating against the constant would reject the very
 * value the dropdown offers.
 */
function buildExtraWhere({ rank, department, college, campus, facultyId } = {}) {
  const conds = [];
  const params = [];

  if (rank) {
    if (!ACADEMIC_RANKS.includes(rank)) throw new BadRequestError('Invalid academic rank.');
    conds.push('f.academic_rank = ?');
    params.push(rank);
  }
  if (department) {
    conds.push('d.name = ?');
    params.push(department);
  }
  if (college) {
    conds.push('d.college = ?');
    params.push(college);
  }
  if (campus) {
    conds.push('f.campus = ?');
    params.push(campus);
  }
  if (facultyId) {
    conds.push('f.id = ?');
    params.push(facultyId);
  }

  return { extraWhere: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

/**
 * The period compliance is measured over.
 *
 * `date_from`/`date_to` win when either is given: the dashboard then counts
 * output *dated* inside that window (a semester, say) rather than everything
 * credited to a cycle year. Without them it stays on the calendar/cycle year
 * it always used, so existing callers are unaffected.
 *
 * Both bounds are inclusive, and either may stand alone — "since January" is
 * a valid question.
 */
function parsePeriod(query) {
  const from = dateParam(query.date_from, 'date_from');
  const to   = dateParam(query.date_to, 'date_to');

  if (from && to && from > to) {
    throw new BadRequestError('date_from must not be later than date_to.');
  }
  if (from || to) return { from, to };

  if (query.year === 'all' || query.year === '') {
    return { year: null };
  }

  return { year: query.year ? parseInt(query.year, 10) : new Date().getFullYear() };
}

/** A `YYYY-MM-DD` bound, or null when absent. Anything else is refused. */
function dateParam(value, field) {
  if (!value) return null;
  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new BadRequestError(`${field} must be a date in YYYY-MM-DD format.`);
  }
  return text;
}

/** A compliance row with numeric counts and its evaluated status (domain/compliance). */
function toComplianceRow(r, window, exemption) {
  const counts = {
    actual_proposals: Number(r.actual_proposals),
    actual_completed: Number(r.actual_completed),
    actual_publications: Number(r.actual_publications),
  };
  return {
    ...r,
    ...counts,
    ...evaluate({ ...r, ...counts }, { open: window.open, exemption }),
  };
}

const ResearchRequirementService = {
  /** Every rank from the roster, saved or not, so the editor always shows all 10. */
  async list() {
    const saved = await requirements.findAll();
    const byRank = new Map(saved.map(r => [r.academic_rank, r]));
    return ACADEMIC_RANKS.map(rank => byRank.get(rank) || defaultRow(rank));
  },

  async upsertAll(body, user) {
    const input = Array.isArray(body?.requirements) ? body.requirements : null;
    if (!input) throw new BadRequestError('requirements must be an array.');

    const rows = input.map(r => {
      if (!ACADEMIC_RANKS.includes(r.academic_rank)) {
        throw new BadRequestError(`Invalid academic rank: ${r.academic_rank}`);
      }
      const min_proposals        = Number(r.min_proposals);
      const min_publications     = Number(r.min_publications);
      const min_completed_papers = Number(r.min_completed_papers);
      if (![min_proposals, min_publications, min_completed_papers].every(isNonNegativeInt)) {
        throw new BadRequestError(`Thresholds for ${r.academic_rank} must be non-negative whole numbers.`);
      }
      return { academic_rank: r.academic_rank, min_proposals, min_publications, min_completed_papers };
    });

    await withTransaction(conn => requirements.upsertMany(rows, user.id, conn));
    return rows;
  },

  /**
   * The submit-quota state for one faculty member in `cycleYear`: their rank's
   * threshold per submission track, how much of it is already spent, and
   * whether another entry of that track may still be handed in.
   *
   * A threshold of 0 reads as "no quota set" — the same meaning computeStatus()
   * gives it — so it is unlimited, never a cap of zero. Otherwise every rank
   * left at the default would be barred from submitting anything at all.
   */
  async submissionQuota(instructorId, { cycleYear, excludeProposalId = null, conn } = {}) {
    if (!instructorId) throw new NotFoundError('No linked faculty record.');
    const year = cycleYear || new Date().getFullYear();

    const row = await requirements.submissionQuota(instructorId, year, excludeProposalId, conn);
    if (!row) throw new NotFoundError('No linked faculty record.');

    const forTrack = (type) => {
      const { min: minKey, used: usedKey } = QUOTA_FIELDS[type];
      const min  = Number(row[minKey])  || 0;
      const used = Number(row[usedKey]) || 0;
      return {
        min,
        used,
        remaining: min > 0 ? Math.max(0, min - used) : null,
        blocked:   min > 0 && used >= min,
      };
    };

    return {
      cycle_year:    year,
      academic_rank: row.academic_rank,
      proposal:       forTrack('proposal'),
      complete_paper: forTrack('complete_paper'),
    };
  },

  /**
   * Refuses a hand-in once the member's rank has already filled its yearly
   * quota for that track. Called from proposalService's two submit paths
   * inside their transaction, so a refusal rolls the attempt back whole.
   *
   * An entry with no cycle year yet cannot be counted against any year, and
   * the readiness gate rejects it seconds later anyway — so it passes here
   * rather than being blocked with a quota message that would not explain it.
   */
  async assertSubmissionAllowed(instructorId, { cycleYear, submissionType, excludeProposalId = null, conn } = {}) {
    if (!cycleYear || !QUOTA_FIELDS[submissionType]) return;

    const quota = await ResearchRequirementService.submissionQuota(
      instructorId, { cycleYear, excludeProposalId, conn }
    );
    const track = quota[submissionType];
    if (!track.blocked) return;

    const { label } = QUOTA_FIELDS[submissionType];
    const noun = track.min === 1 ? label : `${label}s`;
    throw new AppError(
      `You have already met the ${quota.academic_rank} requirement of ${track.min} ${noun} for ${cycleYear}. ` +
      "No further entries can be submitted this cycle year unless the RMEO raises the requirement for your rank.",
      422,
      { payload: { reason: 'quota_met', quota: { ...track, submission_type: submissionType, cycle_year: cycleYear, academic_rank: quota.academic_rank } } }
    );
  },

  async complianceDashboard(query) {
    const period = parsePeriod(query);
    const { extraWhere, params } = buildExtraWhere({
      rank: query.rank,
      department: query.department,
      college: query.college,
      campus: query.campus,
    });

    // Unfiltered, so narrowing the table never shrinks the dropdown itself.
    const campusRows = await requirements.distinctCampuses();

    const onlyActive = query.only_active === 'true' || query.only_active === true ||
      (query.only_active !== 'false' && Boolean(period.from || period.to));

    const window = periodWindow(period);
    const [rows, exemptions] = await Promise.all([
      requirements.complianceRows(period, extraWhere, params, { onlyActive }),
      ComplianceExemptionService.byFacultyFor(window),
    ]);

    const evaluated = rows.map(r => toComplianceRow(r, window, exemptions.get(r.faculty_id)));
    const counts = {};
    for (const r of evaluated) counts[r.status] = (counts[r.status] || 0) + 1;

    return {
      // `year` stays on the payload for the year mode the page defaults to;
      // `period` tells it which window the numbers actually came from.
      year: period.year ?? null,
      period,
      period_open: window.open,
      campuses: campusRows.map(r => r.campus),
      counts,
      rows: query.status ? evaluated.filter(r => r.status === query.status) : evaluated,
    };
  },

  async complianceForFaculty(instructorId, query) {
    if (!instructorId) throw new NotFoundError('No linked faculty record.');

    const period = parsePeriod(query);
    const { extraWhere, params } = buildExtraWhere({ facultyId: instructorId });

    const window = periodWindow(period);
    const [[row], exemptions] = await Promise.all([
      requirements.complianceRows(period, extraWhere, params),
      ComplianceExemptionService.byFacultyFor(window, instructorId),
    ]);
    if (!row) throw new NotFoundError('No linked faculty record.');

    const result = toComplianceRow(row, window, exemptions.get(row.faculty_id));
    return {
      year: period.year ?? null,
      period,
      period_open: window.open,
      ...result,
    };
  },
};

module.exports = ResearchRequirementService;
