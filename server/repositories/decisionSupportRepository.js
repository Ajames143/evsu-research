const { BaseRepository } = require('../data/BaseRepository');

/**
 * Decision support reads, grouped by college (the researcher's department
 * college). `scope` is utils/scope orgScopeSql for the given faculty id column,
 * passed as (facultyIdExpr) => ({ sql, params }).
 */
const COLLEGE = "COALESCE(NULLIF(d.college, ''), 'Unassigned')";

const RESEARCH_FROM = `
  FROM research_proposals rp
  JOIN faculty f ON f.id = rp.instructor_id
  LEFT JOIN departments d ON d.id = f.department_id`;

/** A verified publication linked to this research or its proposal (migration 081). */
const PUBLISHED = `(COALESCE(rp.is_published_study, 0) = 1
  OR EXISTS (SELECT 1 FROM publications p
              WHERE p.deleted_at IS NULL AND p.status = 'completed' AND p.verification_status = 'verified'
                AND p.proposal_id IN (rp.id, rp.parent_proposal_id)))`;

/** Rated high or medium on a pathway, or carrying its legacy candidate flag. */
const RATED = (dimension, flag) => `(rp.${flag} = 1 OR EXISTS (
  SELECT 1 FROM research_opportunity_ratings r
   WHERE r.proposal_id = rp.id AND r.dimension = '${dimension}' AND r.official_rating IN ('high', 'medium')))`;

class DecisionSupportRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  /**
   * Completed studies and how many reached publication. A study is a complete
   * paper accepted at in-house review, or a completed proposal with no such
   * paper linked — so one project is never counted twice.
   */
  publicationConversion(scope) {
    const s = scope('rp.instructor_id');
    return this.rows(
      `SELECT ${COLLEGE} AS college, COUNT(*) AS completed, SUM(${PUBLISHED}) AS published
       ${RESEARCH_FROM}
       WHERE rp.deleted_at IS NULL AND ${s.sql}
         AND ((rp.submission_type = 'complete_paper' AND rp.stage IN ('approved', 'completed'))
              OR (rp.submission_type = 'proposal' AND rp.stage = 'completed'
                  AND NOT EXISTS (SELECT 1 FROM research_proposals cp
                                   WHERE cp.parent_proposal_id = rp.id AND cp.deleted_at IS NULL
                                     AND cp.stage IN ('approved', 'completed'))))
       GROUP BY college ORDER BY college`,
      s.params
    );
  }

  delays(scope) {
    const s = scope('rp.instructor_id');
    return this.rows(
      `SELECT ${COLLEGE} AS college, COUNT(*) AS active,
              SUM(rp.end_date IS NOT NULL AND rp.end_date < CURDATE()) AS overdue
       ${RESEARCH_FROM}
       WHERE rp.deleted_at IS NULL AND rp.stage IN ('approved', 'ongoing') AND ${s.sql}
       GROUP BY college ORDER BY college`,
      s.params
    );
  }

  participation(scope) {
    const s = scope('f.id');
    return this.rows(
      `SELECT ${COLLEGE} AS college, COUNT(*) AS faculty,
              SUM(EXISTS (SELECT 1 FROM research_proposals rp
                           WHERE rp.instructor_id = f.id AND rp.deleted_at IS NULL AND rp.stage <> 'draft'
                             AND rp.created_at >= DATE_SUB(CURDATE(), INTERVAL 2 YEAR))) AS active
         FROM faculty f
         JOIN users u ON u.id = f.user_id AND u.role = 'faculty' AND u.is_active = 1 AND u.deleted_at IS NULL
         LEFT JOIN departments d ON d.id = f.department_id
        WHERE ${s.sql}
        GROUP BY college ORDER BY college`,
      s.params
    );
  }

  techTransfer(scope) {
    const s = scope('rp.instructor_id');
    return this.rows(
      `SELECT ${COLLEGE} AS college, COUNT(*) AS candidates,
              SUM(EXISTS (SELECT 1 FROM tech_transfers tt
                           WHERE tt.deleted_at IS NULL AND tt.proposal_id IN (rp.id, rp.parent_proposal_id))) AS referred
       ${RESEARCH_FROM}
       WHERE rp.deleted_at IS NULL AND rp.stage NOT IN ('draft', 'rejected')
         AND ${RATED('tech_transfer', 'tech_transfer_potential')} AND ${s.sql}
       GROUP BY college ORDER BY college`,
      s.params
    );
  }

  /**
   * Research rated for external funding, and how many already have it. External
   * funding is a DOST-survey entry from government, private or foreign sources.
   */
  fundingPotential(scope) {
    const s = scope('rp.instructor_id');
    return this.row(
      `SELECT COUNT(*) AS potential,
              SUM(NOT EXISTS (SELECT 1 FROM proposal_dost_entries pde
                               WHERE pde.proposal_id = rp.id
                                 AND pde.source_of_funding IN ('other_gov', 'private', 'foreign'))) AS unfunded
       ${RESEARCH_FROM}
       WHERE rp.deleted_at IS NULL AND rp.stage NOT IN ('draft', 'rejected')
         AND ${RATED('external_funding', 'funding_eligible')} AND ${s.sql}`,
      s.params
    );
  }

  /**
   * Research per active URDEA agenda (the In-House Review form's catalogue,
   * migration 093). A record counts under an agenda through the urdea_agenda
   * column both forms store it in, or a linked sdg_goal option of that name —
   * the way the research list's SDG / URDEA filter matches it.
   */
  urdeaCoverage(scope) {
    const s = scope('rp.instructor_id');
    return this.rows(
      `SELECT a.label,
              (SELECT COUNT(DISTINCT rp.id)
                 ${RESEARCH_FROM}
                WHERE rp.deleted_at IS NULL AND rp.stage <> 'draft' AND ${s.sql}
                  AND (rp.urdea_agenda = a.label
                       OR EXISTS (SELECT 1 FROM proposal_form_options pfo
                                    JOIN form_options fo ON fo.id = pfo.option_id
                                   WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_goal'
                                     AND fo.label = a.label))) AS proposals
         FROM (SELECT label, MIN(sort_order) AS sort_order FROM form_options
                WHERE list_key = 'sdg_goal' AND form_type = 'complete_paper' AND is_active = 1
                GROUP BY label) a
        ORDER BY proposals ASC, a.sort_order`,
      s.params
    );
  }

  /** Proposals per active priority agenda area, matched as the research list matches it. */
  agendaCoverage(scope) {
    const s = scope('rp.instructor_id');
    return this.rows(
      `SELECT a.label,
              (SELECT COUNT(DISTINCT rp.id)
                 ${RESEARCH_FROM}
                WHERE rp.deleted_at IS NULL AND rp.stage <> 'draft' AND ${s.sql}
                  AND (rp.priority_agenda = a.label
                       OR EXISTS (SELECT 1 FROM proposal_form_options pfo
                                    JOIN form_options fo ON fo.id = pfo.option_id
                                   WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'priority_agenda'
                                     AND fo.label = a.label))) AS proposals
         FROM (SELECT DISTINCT label FROM form_options
                WHERE list_key = 'priority_agenda' AND is_active = 1) a
        ORDER BY proposals ASC, a.label`,
      s.params
    );
  }
}

module.exports = new DecisionSupportRepository();
