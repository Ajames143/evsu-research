const requirements = require('../repositories/researchRequirementRepository');
const { withTransaction } = require('../data/transaction');
const { ACADEMIC_RANKS } = require('../constants/workflow');
const { BadRequestError, NotFoundError } = require('../core/AppError');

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

function isNonNegativeInt(v) {
  return Number.isInteger(v) && v >= 0;
}

/**
 * met/not_met/no_requirement — pure, so the dashboard and the "how am I doing"
 * card on a faculty member's own dashboard compute it identically.
 */
function computeStatus(required, actual) {
  const mins = [required.min_proposals, required.min_publications, required.min_completed_papers];
  if (mins.every(m => Number(m) === 0)) return 'no_requirement';

  const pairs = [
    [required.min_proposals, actual.actual_proposals],
    [required.min_publications, actual.actual_publications],
    [required.min_completed_papers, actual.actual_completed],
  ];
  const allMet = pairs.every(([min, act]) => Number(min) === 0 || Number(act) >= Number(min));
  return allMet ? 'met' : 'not_met';
}

/** Builds the optional rank/department (and, for a single-faculty lookup, id) filter. */
function buildExtraWhere({ rank, department, facultyId } = {}) {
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
  if (facultyId) {
    conds.push('f.id = ?');
    params.push(facultyId);
  }

  return { extraWhere: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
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

  computeStatus,

  async complianceDashboard(query) {
    const year = query.year ? parseInt(query.year, 10) : new Date().getFullYear();
    const { extraWhere, params } = buildExtraWhere({ rank: query.rank, department: query.department });

    const rows = await requirements.complianceRows(year, extraWhere, params);
    return {
      year,
      rows: rows.map(r => ({
        ...r,
        actual_proposals: Number(r.actual_proposals),
        actual_completed: Number(r.actual_completed),
        actual_publications: Number(r.actual_publications),
        min_proposals: Number(r.min_proposals) || 0,
        min_publications: Number(r.min_publications) || 0,
        min_completed_papers: Number(r.min_completed_papers) || 0,
        status: computeStatus(
          { min_proposals: r.min_proposals || 0, min_publications: r.min_publications || 0, min_completed_papers: r.min_completed_papers || 0 },
          { actual_proposals: r.actual_proposals, actual_publications: r.actual_publications, actual_completed: r.actual_completed }
        ),
      })),
    };
  },

  async complianceForFaculty(instructorId, query) {
    if (!instructorId) throw new NotFoundError('No linked faculty record.');

    const year = query.year ? parseInt(query.year, 10) : new Date().getFullYear();
    const { extraWhere, params } = buildExtraWhere({ facultyId: instructorId });

    const [row] = await requirements.complianceRows(year, extraWhere, params);
    if (!row) throw new NotFoundError('No linked faculty record.');

    const required = {
      min_proposals: Number(row.min_proposals) || 0,
      min_publications: Number(row.min_publications) || 0,
      min_completed_papers: Number(row.min_completed_papers) || 0,
    };
    const actual = {
      actual_proposals: Number(row.actual_proposals),
      actual_completed: Number(row.actual_completed),
      actual_publications: Number(row.actual_publications),
    };

    return {
      year,
      faculty_id: row.faculty_id,
      name: row.name,
      academic_rank: row.academic_rank,
      department: row.department,
      ...required,
      ...actual,
      status: computeStatus(required, actual),
    };
  },
};

module.exports = ResearchRequirementService;
