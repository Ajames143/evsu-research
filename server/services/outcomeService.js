const outcomes = require('../repositories/outcomeRepository');
const { assertOwnsProposal } = require('./proposalAccess');
const { buildPatch, raw } = require('../core/sqlPatch');
const { BadRequestError, NotFoundError } = require('../core/AppError');
const { cleanPastDate } = require('../domain/fieldSchema');
const { isScoped, scopedInstructorId, isManager, isOrgScoped, orgScopeSql } = require('../utils/scope');
const { parsePagination, buildMeta } = require('../core/pagination');

const OWNERSHIP_MESSAGE = 'You can only manage outcomes for your own proposals.';
const MILESTONE_STATUSES = ['pending', 'in_progress', 'done'];

/** Narrows a list to one proposal and, for scoped roles, to the caller's own. */
function scopeList(user, proposalId, baseWhere, proposalColumn) {
  let where = baseWhere;
  const params = [];

  if (proposalId) {
    where += ` AND ${proposalColumn} = ?`;
    params.push(proposalId);
  }
  if (isScoped(user)) {
    where += ' AND rp.instructor_id = ?';
    params.push(scopedInstructorId(user));
  }
  if (isOrgScoped(user)) {
    const org = orgScopeSql(user, 'rp.instructor_id');
    where += ` AND ${org.sql}`;
    params.push(...org.params);
  }
  return { where, params };
}

/**
 * A manager may touch any record; anyone else must own the proposal it hangs
 * off. Used by every edit path below, after the record has been located.
 */
async function assertMayEdit(user, proposalId) {
  if (isManager(user)) return;
  await assertOwnsProposal(user, proposalId, OWNERSHIP_MESSAGE);
}

const OutcomeService = {
  // ── Indicators ────────────────────────────────────────────────────────────

  async listIndicators(user, query) {
    const { where, params } = scopeList(user, query.proposal_id || null, 'WHERE pi.deleted_at IS NULL', 'pi.proposal_id');
    const pagination = parsePagination(query, { defaultPerPage: 20, maxPerPage: 100 });
    const [total, rows] = await Promise.all([
      outcomes.countIndicators(where, params),
      outcomes.findIndicatorPage(where, params, pagination),
    ]);
    return { data: rows, meta: buildMeta(total, pagination) };
  },

  async createIndicator({ proposal_id, name, unit, baseline_value, target_value, target_date }, user) {
    if (!proposal_id || !name || !name.trim() || target_value === undefined) {
      throw new BadRequestError('proposal_id, name, and target_value are required.');
    }
    await assertOwnsProposal(user, proposal_id, OWNERSHIP_MESSAGE);

    const id = await outcomes.createIndicator({
      proposalId: proposal_id,
      name: name.trim(),
      unit: unit || null,
      baselineValue: baseline_value ?? null,
      targetValue: target_value,
      targetDate: target_date || null,
    });
    return { id, audit: { proposal_id, name, target_value } };
  },

  async updateIndicator(indicatorId, body, user) {
    const indicator = await outcomes.findLiveIndicator(indicatorId);
    if (!indicator) throw new NotFoundError('Indicator not found.');
    await assertMayEdit(user, indicator.proposal_id);

    const { name, unit, baseline_value, target_value, target_date } = body;
    if (name !== undefined && !name.trim()) {
      throw new BadRequestError('name must not be blank.');
    }
    await outcomes.patchIndicator(indicatorId, buildPatch({
      name: name !== undefined ? name.trim() : undefined,
      unit,
      baseline_value,
      target_value,
      target_date,
    }));
  },

  async deleteIndicator(indicatorId, user) {
    const indicator = await outcomes.findIndicator(indicatorId);
    if (!indicator) throw new NotFoundError('Indicator not found.');
    await assertMayEdit(user, indicator.proposal_id);
    await outcomes.softDeleteIndicator(indicatorId);
  },

  /** Log an actual value against an indicator. */
  async addReading(indicatorId, { actual_value, as_of_date, remarks }, user) {
    if (actual_value === undefined || !as_of_date) {
      throw new BadRequestError('actual_value and as_of_date are required.');
    }
    // A reading records an observed value — it must not be dated in the future.
    const safeAsOfDate = cleanPastDate(as_of_date);
    if (!safeAsOfDate) throw new BadRequestError('as_of_date must be a valid YYYY-MM-DD date.');

    const indicator = await outcomes.findLiveIndicator(indicatorId);
    if (!indicator) throw new NotFoundError('Indicator not found.');
    await assertMayEdit(user, indicator.proposal_id);

    const id = await outcomes.createReading({
      indicatorId,
      actualValue: actual_value,
      asOfDate: safeAsOfDate,
      remarks: remarks || null,
      recordedBy: user.id,
    });
    return { id, audit: { indicator_id: indicatorId, actual_value, as_of_date: safeAsOfDate } };
  },

  // ── Milestones ────────────────────────────────────────────────────────────

  async listMilestones(user, query) {
    const { where, params } = scopeList(user, query.proposal_id || null, 'WHERE pm.deleted_at IS NULL', 'pm.proposal_id');
    const pagination = parsePagination(query, { defaultPerPage: 20, maxPerPage: 100 });
    const [total, rows] = await Promise.all([
      outcomes.countMilestones(where, params),
      outcomes.findMilestonePage(where, params, pagination),
    ]);
    return { data: rows, meta: buildMeta(total, pagination) };
  },

  async createMilestone({ proposal_id, title, due_date }, user) {
    if (!proposal_id || !title || !title.trim() || !due_date) {
      throw new BadRequestError('proposal_id, title, and due_date are required.');
    }
    await assertOwnsProposal(user, proposal_id, OWNERSHIP_MESSAGE);

    const id = await outcomes.createMilestone({
      proposalId: proposal_id,
      title: title.trim(),
      dueDate: due_date,
    });
    return { id, audit: { proposal_id, title, due_date } };
  },

  async updateMilestone(milestoneId, { title, due_date, status }, user) {
    const milestone = await outcomes.findLiveMilestone(milestoneId);
    if (!milestone) throw new NotFoundError('Milestone not found.');
    await assertMayEdit(user, milestone.proposal_id);

    if (status && !MILESTONE_STATUSES.includes(status)) throw new BadRequestError('Invalid status.');

    await outcomes.patchMilestone(milestoneId, buildPatch({
      title: title !== undefined ? title.trim() : undefined,
      due_date,
      status,
      // Stamp the completion date the first time a milestone reaches 'done',
      // and leave it alone on every other transition.
      completed_at: status !== undefined
        ? raw("completed_at = CASE WHEN ? = 'done' THEN NOW() ELSE completed_at END", status)
        : undefined,
    }));
  },

  async deleteMilestone(milestoneId, user) {
    const milestone = await outcomes.findMilestone(milestoneId);
    if (!milestone) throw new NotFoundError('Milestone not found.');
    await assertMayEdit(user, milestone.proposal_id);
    await outcomes.softDeleteMilestone(milestoneId);
  },
};

module.exports = OutcomeService;
