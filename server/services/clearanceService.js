const clearance = require('../repositories/clearanceRepository');
const { withTransaction } = require('../data/transaction');
const { BadRequestError, NotFoundError } = require('../core/AppError');
const { ACADEMIC_RANKS } = require('../constants/workflow');

/**
 * Faculty research clearance.
 *
 * Clearance asks one question of data the system already holds: by the
 * period's cutoff, had this member recorded the output their rank requires?
 * Nothing is submitted at clearance time — output entered back in May is
 * exactly what June reads.
 *
 * The verdict is computed, never typed. A human can override it, and the
 * override sits beside the computed value rather than replacing it, so the
 * record always shows both what the rules said and what was decided.
 */

const STATUSES = ['cleared', 'not_cleared'];

/** A `YYYY-MM-DD` date, or null when absent. Anything else is refused. */
function dateParam(value, field, { required = false } = {}) {
  if (!value) {
    if (required) throw new BadRequestError(`${field} is required.`);
    return null;
  }
  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new BadRequestError(`${field} must be a date in YYYY-MM-DD format.`);
  }
  return text;
}

/**
 * Whether one member's output meets their rank's threshold.
 *
 * A rank with every threshold at zero has nothing to fail against, so it
 * clears — the same reading `computeStatus` in researchRequirementService
 * gives an unset requirement. Refusing clearance to a rank the RMEO has not
 * configured would block the very people no requirement was set for.
 */
function computeStatus(row) {
  const pairs = [
    [row.min_proposals, row.actual_proposals],
    [row.min_publications, row.actual_publications],
    [row.min_completed_papers, row.actual_completed],
  ];
  const met = pairs.every(([min, actual]) => Number(min) === 0 || Number(actual) >= Number(min));
  return met ? 'cleared' : 'not_cleared';
}

/** The verdict that actually applies: the override when one was recorded. */
const effectiveStatus = (row) => row.override_status || row.status;

/** Shapes one roster row for the API, computing the live verdict. */
function present(row) {
  const status = computeStatus(row);
  return {
    faculty_id: row.faculty_id,
    name: row.name,
    academic_rank: row.academic_rank,
    department: row.department,
    college: row.college,
    campus: row.campus,
    min_proposals: Number(row.min_proposals),
    min_publications: Number(row.min_publications),
    min_completed_papers: Number(row.min_completed_papers),
    actual_proposals: Number(row.actual_proposals),
    actual_publications: Number(row.actual_publications),
    actual_completed: Number(row.actual_completed),
    // What the rules say right now.
    status,
    // What was snapshotted when the period was last run, if ever.
    recorded_status: row.recorded_status || null,
    computed_at: row.computed_at || null,
    override_status: row.override_status || null,
    override_reason: row.override_reason || null,
    override_at: row.override_at || null,
    effective_status: row.override_status || status,
    // Drifted since the period was run — the roster is live, the record is not.
    stale: Boolean(row.recorded_status) && row.recorded_status !== status,
  };
}

/** The rank/department/college/campus filter, mirroring the compliance dashboard's. */
function buildExtraWhere({ rank, department, college, campus, facultyId } = {}) {
  const conds = [];
  const params = [];

  if (rank) {
    if (!ACADEMIC_RANKS.includes(rank)) throw new BadRequestError('Invalid academic rank.');
    conds.push('f.academic_rank = ?');
    params.push(rank);
  }
  if (department) { conds.push('d.name = ?');    params.push(department); }
  if (college)    { conds.push('d.college = ?'); params.push(college); }
  if (campus)     { conds.push('f.campus = ?');  params.push(campus); }
  if (facultyId)  { conds.push('f.id = ?');      params.push(facultyId); }

  return { extraWhere: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

async function requirePeriod(periodId) {
  const period = await clearance.findPeriod(periodId);
  if (!period) throw new NotFoundError('Clearance period not found.');
  return period;
}

const ClearanceService = {
  computeStatus,
  effectiveStatus,

  async listPeriods() {
    const rows = await clearance.findPeriods();
    return rows.map(p => ({ ...p, is_open: !!p.is_open, recorded_count: Number(p.recorded_count) }));
  },

  async createPeriod(body, user) {
    const name = String(body?.name || '').trim();
    if (!name) throw new BadRequestError('A period name is required.');

    const cutoffOn   = dateParam(body?.cutoff_on, 'cutoff_on', { required: true });
    const countsFrom = dateParam(body?.counts_from, 'counts_from');
    if (countsFrom && countsFrom > cutoffOn) {
      throw new BadRequestError('counts_from must not be later than cutoff_on.');
    }

    const cycleYear = Number(body?.cycle_year) || Number(cutoffOn.slice(0, 4));

    const id = await clearance.createPeriod({
      name, cycleYear, countsFrom, cutoffOn, createdBy: user.id,
    });
    return { id, name, cycle_year: cycleYear, counts_from: countsFrom, cutoff_on: cutoffOn };
  },

  async updatePeriod(periodId, body) {
    const existing = await requirePeriod(periodId);

    const name = String(body?.name ?? existing.name).trim();
    if (!name) throw new BadRequestError('A period name is required.');

    const cutoffOn   = dateParam(body?.cutoff_on ?? existing.cutoff_on, 'cutoff_on', { required: true });
    const countsFrom = dateParam(body?.counts_from ?? existing.counts_from, 'counts_from');
    if (countsFrom && countsFrom > cutoffOn) {
      throw new BadRequestError('counts_from must not be later than cutoff_on.');
    }

    const cycleYear = Number(body?.cycle_year ?? existing.cycle_year);
    const isOpen = body?.is_open === undefined ? existing.is_open : (body.is_open ? 1 : 0);

    await clearance.updatePeriod(periodId, { name, cycleYear, countsFrom, cutoffOn, isOpen });
    return { id: periodId, name, cycle_year: cycleYear, counts_from: countsFrom, cutoff_on: cutoffOn, is_open: !!isOpen };
  },

  /** The live roster for a period, with any stored verdicts and overrides merged in. */
  async roster(periodId, query = {}) {
    const period = await requirePeriod(periodId);
    const { extraWhere, params } = buildExtraWhere(query);

    const rows = await clearance.clearanceRows(period, extraWhere, params);
    const presented = rows.map(present);

    return {
      period: { ...period, is_open: !!period.is_open },
      summary: {
        total: presented.length,
        cleared: presented.filter(r => r.effective_status === 'cleared').length,
        not_cleared: presented.filter(r => r.effective_status === 'not_cleared').length,
        overridden: presented.filter(r => r.override_status).length,
        recorded: presented.filter(r => r.recorded_status).length,
      },
      rows: presented,
    };
  },

  /**
   * Run the period: snapshot every member's current verdict.
   *
   * Re-running is safe and is the intended way to pick up output recorded
   * since the last run — it refreshes the computed side of each row and
   * leaves every override untouched.
   */
  async run(periodId) {
    const period = await requirePeriod(periodId);
    const rows = await clearance.clearanceRows(period);

    await withTransaction(async (conn) => {
      for (const row of rows) {
        await clearance.upsertVerdict({
          periodId,
          facultyId: row.faculty_id,
          status: computeStatus(row),
          academicRank: row.academic_rank,
          minProposals: Number(row.min_proposals),
          minPublications: Number(row.min_publications),
          minCompletedPapers: Number(row.min_completed_papers),
          actualProposals: Number(row.actual_proposals),
          actualPublications: Number(row.actual_publications),
          actualCompleted: Number(row.actual_completed),
        }, conn);
      }
    });

    return { period_id: periodId, recorded: rows.length };
  },

  /**
   * Override one verdict, or lift an override by sending a null status.
   *
   * A reason is required when overriding, because the whole point of keeping
   * the computed verdict alongside it is to be able to explain the difference
   * later.
   */
  async override(periodId, facultyId, body, user) {
    await requirePeriod(periodId);

    const raw = body?.status ?? null;
    const status = raw === null || raw === '' ? null : String(raw);
    if (status !== null && !STATUSES.includes(status)) {
      throw new BadRequestError(`"${status}" is not a clearance status.`);
    }

    const reason = String(body?.reason || '').trim();
    if (status !== null && !reason) {
      throw new BadRequestError('Give a reason for overriding the computed verdict.');
    }

    const existing = await clearance.findVerdict(periodId, facultyId);
    if (!existing) {
      throw new BadRequestError('Run the clearance period before overriding a verdict.');
    }

    await clearance.setOverride({
      periodId,
      facultyId,
      status,
      reason: status === null ? null : reason.slice(0, 500),
      userId: user.id,
    });

    return { faculty_id: facultyId, override_status: status, reason: status === null ? null : reason };
  },

  /**
   * One faculty member's own clearance, for the period asked for or the open
   * one. A member with no period to be cleared under is not an error — there
   * is simply nothing to show yet.
   */
  async forFaculty(instructorId, query = {}) {
    if (!instructorId) throw new NotFoundError('No linked faculty record.');

    const period = query.period_id
      ? await requirePeriod(Number(query.period_id))
      : await clearance.findOpenPeriod();
    if (!period) return { period: null, clearance: null };

    const { extraWhere, params } = buildExtraWhere({ facultyId: instructorId });
    const [row] = await clearance.clearanceRows(period, extraWhere, params);
    if (!row) throw new NotFoundError('No linked faculty record.');

    return {
      period: { ...period, is_open: !!period.is_open },
      clearance: present(row),
    };
  },
};

module.exports = ClearanceService;
