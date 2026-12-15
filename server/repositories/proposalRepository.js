const { BaseRepository } = require('../data/BaseRepository');
/** Research outputs that belong to one study and go when it is deleted. */
const OUTPUT_TABLES = [
  'publications', 'dissemination_records', 'tech_transfers',
  'commercialization_records', 'research_policy_utilizations', 'research_certificates',
];
const { CAMPUS_EXPR, COLLEGE_EXPR, FILED_AT_EXPR, DISPLAY_STAGE_EXPR, RESEARCH_STATUS_EXPR, HAS_ACCEPTED_PAPER } = require('../domain/proposalFilters');
const { periodExpr } = require('../core/analytics');

/** The joins every filtered proposal query shares (see domain/proposalFilters). */
const PROPOSAL_FROM = `FROM research_proposals rp
       JOIN faculty f ON f.id = rp.instructor_id
       JOIN departments d ON d.id = f.department_id`;

/**
 * The breakdowns analytics and filter options can count by. A multi-valued
 * field joins its child rows, so one proposal counts once under each value it
 * carries — which is why countsBy() counts DISTINCT rp.id.
 */
function formOptionBreakdown(listKey, legacyColumn) {
  return {
    expr: `COALESCE(fo_${listKey}.label, NULLIF(${legacyColumn}, ''))`,
    join: `LEFT JOIN proposal_form_options pfo_${listKey}
                  ON pfo_${listKey}.proposal_id = rp.id AND pfo_${listKey}.list_key = '${listKey}'
           LEFT JOIN form_options fo_${listKey} ON fo_${listKey}.id = pfo_${listKey}.option_id`,
  };
}

const BREAKDOWNS = {
  stage:            { expr: 'rp.stage' },
  status:           { expr: 'rp.status' },
  submission_type:  { expr: 'rp.submission_type' },
  cycle_year:       { expr: 'rp.cycle_year' },
  campus:           { expr: CAMPUS_EXPR },
  college:          { expr: COLLEGE_EXPR },
  department:       { expr: 'd.name' },
  program:          { expr: '(SELECT pg.name FROM programs pg WHERE pg.id = f.program_id)' },
  academic_rank:    { expr: "NULLIF(f.academic_rank, '')" },
  type_of_research: { expr: "NULLIF(rp.type_of_research, '')" },
  cluster:                 formOptionBreakdown('cluster', 'rp.research_cluster'),
  priority_agenda:         formOptionBreakdown('priority_agenda', 'rp.priority_agenda'),
  socioeconomic_objective: formOptionBreakdown('socioeconomic_objective', 'rp.socioeconomic_objective'),
  // The SDG goal name, read the way the list column reads it (see domain/proposalFilters sdg).
  sdg: {
    expr: `COALESCE(NULLIF(rp.urdea_agenda, ''),
            (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id
              WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_goal' ORDER BY fo.sort_order LIMIT 1),
            (SELECT CONCAT('SDG ', ps.sdg_number) FROM proposal_sdgs ps
              WHERE ps.proposal_id = rp.id ORDER BY ps.sdg_number LIMIT 1))`,
  },
  funding_source: {
    expr: 'pde.source_of_funding',
    join: 'JOIN proposal_dost_entries pde ON pde.proposal_id = rp.id',
  },
};

/**
 * research_proposals — the system's central aggregate, plus the tables that
 * hang directly off a submission: authors, documents, SDG tags, the
 * multi-select classification, and the DOST survey entries.
 *
 * Shared by the proposal workflow itself and by the modules that attach to a
 * proposal (budget, outcomes, dissemination, ethics …).
 */
class ProposalRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  // ── Shared lookups ────────────────────────────────────────────────────────

  /** The proposal id, only if this researcher owns it and it is not deleted. */
  findOwned(proposalId, instructorId) {
    return this.row(
      'SELECT id FROM research_proposals WHERE id = ? AND instructor_id = ? AND deleted_at IS NULL',
      [proposalId, instructorId]
    );
  }

  findLive(proposalId, columns = '*') {
    return this.row(
      `SELECT ${columns} FROM research_proposals WHERE id = ? AND deleted_at IS NULL`,
      [proposalId]
    );
  }

  /** A proposal with the account behind it — the person to notify. */
  findWithProponentUser(proposalId) {
    return this.row(
      `SELECT rp.id, rp.title, rp.instructor_id, i.user_id, i.first_name, i.last_name
         FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id = i.id
        WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId]
    );
  }

  /**
   * Returns proposals whose titles are similar to the given query.
   * Searches globally (across all instructors) so staff can see if the same
   * title was already submitted by someone else too.
   * Uses a word-overlap heuristic: returns rows where any significant word in
   * `titleQuery` appears in the stored title, then the caller can rank/filter.
   *
   * @param {string}  titleQuery   - the title being typed
   * @param {number}  instructorId - the submitting instructor (to flag own-vs-other)
   * @param {number}  [excludeId]  - proposal id to exclude (when editing an existing one)
   * @param {number}  [limit=5]    - max results
   */
  findSimilarTitles(titleQuery, instructorId, excludeId = null, limit = 5) {
    // Strip common stop words, keep tokens of 4+ chars for matching
    const words = titleQuery
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 4 && !['with','that','this','from','into','have','been','were','will','they','their','when','which','your','more','than','about','over','some','such','then','also','very','each','most'].includes(w));

    if (!words.length) return Promise.resolve([]);

    // Build a LIKE clause for each significant word
    const likeClauses = words.map(() => `LOWER(rp.title) LIKE ?`).join(' OR ');
    const likeParams  = words.map(w => `%${w}%`);
    const excludeClause = excludeId ? 'AND rp.id != ?' : '';

    return this.rows(
      `SELECT rp.id, rp.title, rp.submission_type, rp.status, rp.stage,
              rp.cycle_year, rp.quarter,
              (rp.instructor_id = ?) AS is_own,
              CONCAT(f.first_name, ' ', f.last_name) AS author_name
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
        WHERE rp.deleted_at IS NULL
          AND (${likeClauses})
          ${excludeClause}
        ORDER BY
          (rp.instructor_id = ?) DESC,
          rp.created_at DESC
        LIMIT ?`,
      [instructorId, ...likeParams, ...(excludeId ? [excludeId] : []), instructorId, limit]
    );
  }

  // ── List ──────────────────────────────────────────────────────────────────
  //
  // `where` comes from domain/proposalFilters, which assumes the rp / f / d
  // aliases of PROPOSAL_FROM.

  count(where, params) {
    return this.value(`SELECT COUNT(*) AS total ${PROPOSAL_FROM} ${where}`, params);
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT rp.id, rp.title, rp.submission_type, rp.instructor_id, rp.cycle_year, rp.quarter,
              rp.status, rp.stage, rp.progress_percent, rp.budget,
              ${DISPLAY_STAGE_EXPR} AS display_stage, ${RESEARCH_STATUS_EXPR} AS research_status,
              rp.submitted_at, rp.created_at, rp.start_date, rp.end_date,
              (CASE WHEN ${HAS_ACCEPTED_PAPER} THEN 1 ELSE 0 END) AS has_accepted_paper,
              (SELECT sa.name FROM submission_authors sa
                WHERE sa.proposal_id = rp.id AND sa.author_role = 'lead'
                ORDER BY sa.sort_order, sa.id LIMIT 1) AS lead_author_name,
              (SELECT GROUP_CONCAT(sa.name ORDER BY sa.sort_order SEPARATOR ', ')
                 FROM submission_authors sa
                WHERE sa.proposal_id = rp.id AND sa.author_role = 'co') AS co_authors,
              (SELECT GROUP_CONCAT(sa.instructor_id)
                 FROM submission_authors sa
                WHERE sa.proposal_id = rp.id AND sa.author_role = 'co' AND sa.instructor_id IS NOT NULL) AS co_author_instructor_ids,
              (SELECT pd.file_name FROM proposal_documents pd
                WHERE pd.proposal_id = rp.id AND pd.doc_type IN ('proposal', 'complete_paper')
                ORDER BY pd.created_at DESC LIMIT 1) AS file_name,
              (SELECT pd.file_path FROM proposal_documents pd
                WHERE pd.proposal_id = rp.id AND pd.doc_type IN ('proposal', 'complete_paper')
                ORDER BY pd.created_at DESC LIMIT 1) AS file_path,
              (SELECT pd.file_size FROM proposal_documents pd
                WHERE pd.proposal_id = rp.id AND pd.doc_type IN ('proposal', 'complete_paper')
                ORDER BY pd.created_at DESC LIMIT 1) AS file_size,
              rp.funding_eligible, rp.tech_transfer_potential, rp.commercialization_potential,
              rp.future_plan_pathways, rp.future_plans,
              (CASE WHEN COALESCE(rp.submission_type, 'proposal') <> 'complete_paper' AND rp.stage <> 'completed' AND rp.status <> 'completed' AND COALESCE(rp.progress_percent, 0) < 100 AND (rp.stage IN ('approved', 'ongoing') OR rp.is_ongoing_study = 1) THEN 1 ELSE 0 END) AS is_ongoing,
              (CASE WHEN EXISTS (SELECT 1 FROM tech_transfers tt WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_tech_transfer,
              (SELECT tt.id FROM tech_transfers tt
                WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL
                ORDER BY tt.updated_at DESC, tt.id DESC LIMIT 1) AS tech_transfer_id,
              (CASE WHEN EXISTS (SELECT 1 FROM research_policy_utilizations rpu WHERE rpu.proposal_id = rp.id AND rpu.deleted_at IS NULL) OR EXISTS (SELECT 1 FROM policies pol WHERE pol.source_proposal_id = rp.id AND pol.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_policy,
              (CASE WHEN EXISTS (SELECT 1 FROM commercialization_records cr WHERE cr.proposal_id = rp.id AND cr.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_commercialization,
              (SELECT cr.id FROM commercialization_records cr
                WHERE cr.proposal_id = rp.id AND cr.deleted_at IS NULL
                ORDER BY cr.updated_at DESC, cr.id DESC LIMIT 1) AS commercialization_id,
              (CASE WHEN EXISTS (SELECT 1 FROM publications pub WHERE pub.proposal_id = rp.id AND pub.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_publication,
              (SELECT pub.id FROM publications pub
                WHERE pub.proposal_id = rp.id AND pub.deleted_at IS NULL
                ORDER BY pub.publication_date DESC, pub.id DESC LIMIT 1) AS publication_id,
              (CASE WHEN EXISTS (SELECT 1 FROM dissemination_records dr WHERE dr.proposal_id = rp.id AND dr.type = 'conference_presentation' AND dr.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_presentation,
              (SELECT dr.id FROM dissemination_records dr
                WHERE dr.proposal_id = rp.id AND dr.type = 'conference_presentation' AND dr.deleted_at IS NULL
                ORDER BY dr.updated_at DESC, dr.id DESC LIMIT 1) AS presentation_id,
              COALESCE(
                rp.urdea_agenda,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_goal' LIMIT 1),
                (SELECT CONCAT('SDG ', ps.sdg_number) FROM proposal_sdgs ps WHERE ps.proposal_id = rp.id LIMIT 1)
              ) AS urdea_agenda,
              COALESCE(
                rp.urdea_target,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_target' LIMIT 1),
                (SELECT ps.target_code FROM proposal_sdgs ps WHERE ps.proposal_id = rp.id AND ps.target_code IS NOT NULL LIMIT 1)
              ) AS urdea_target,
              COALESCE(
                rp.urdea_indicator,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_indicator' LIMIT 1),
                (SELECT ps.indicator_code FROM proposal_sdgs ps WHERE ps.proposal_id = rp.id AND ps.indicator_code IS NOT NULL LIMIT 1)
              ) AS urdea_indicator,
              COALESCE(
                rp.research_cluster,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'cluster' LIMIT 1)
              ) AS research_cluster,
              COALESCE(
                rp.priority_agenda,
                (SELECT GROUP_CONCAT(fo.label SEPARATOR ', ') FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'priority_agenda')
              ) AS priority_agenda,
              COALESCE(
                rp.socioeconomic_objective,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'socioeconomic_objective' LIMIT 1)
              ) AS socioeconomic_objective,
              rp.reference_code, ${CAMPUS_EXPR} AS campus, ${COLLEGE_EXPR} AS college,
              f.first_name, f.last_name, f.photo, f.academic_rank,
              d.name AS department
       ${PROPOSAL_FROM}
       ${where} ORDER BY rp.created_at DESC LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  // ── Analytics ─────────────────────────────────────────────────────────────

  /** Headline figures for a filtered slice. */
  analyticsTotals(where, params) {
    return this.row(
      `SELECT COUNT(*) AS total,
              SUM(COALESCE(rp.submission_type, 'proposal') = 'proposal' AND NOT ${HAS_ACCEPTED_PAPER}) AS proposals,
              SUM(rp.submission_type = 'complete_paper') AS complete_papers,
              SUM(rp.stage IN ('submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred')) AS in_review,
              SUM(rp.stage IN ('approved', 'ongoing', 'completed')) AS approved,
              SUM(rp.stage IN ('approved', 'ongoing', 'completed', 'rejected')) AS decided,
              SUM(rp.stage = 'completed') AS completed,
              SUM(rp.stage IN ('approved', 'ongoing') AND rp.end_date IS NOT NULL AND rp.end_date < CURDATE()) AS overdue,
              SUM(rp.budget) AS budget_sum,
              AVG(NULLIF(rp.budget, 0)) AS budget_avg,
              MIN(NULLIF(rp.budget, 0)) AS budget_min,
              MAX(rp.budget) AS budget_max,
              AVG(CASE WHEN rp.submitted_at IS NOT NULL AND rp.approved_at IS NOT NULL
                       THEN DATEDIFF(rp.approved_at, rp.submitted_at) END) AS avg_review_days,
              AVG(CASE WHEN rp.start_date IS NOT NULL AND rp.end_date IS NOT NULL
                       THEN DATEDIFF(rp.end_date, rp.start_date) END) AS avg_duration_days,
              AVG(CASE WHEN rp.approved_at IS NOT NULL AND rp.end_date IS NOT NULL
                       THEN DATEDIFF(rp.end_date, rp.approved_at) END) AS avg_completion_days
         ${PROPOSAL_FROM}
         ${where}`,
      params
    );
  }

  /** The filtered rows an export writes out, capped so one request cannot dump everything unbounded. */
  findForExport(where, params, limit) {
    return this.rows(
      `SELECT rp.reference_code, rp.title, rp.submission_type, rp.cycle_year, rp.quarter,
              rp.stage, rp.budget, rp.funding_source,
              rp.created_at, rp.submitted_at, rp.approved_at, rp.start_date, rp.end_date,
              ${CAMPUS_EXPR} AS campus, ${COLLEGE_EXPR} AS college,
              f.first_name, f.last_name, d.name AS department
         ${PROPOSAL_FROM}
         ${where}
        ORDER BY rp.created_at DESC
        LIMIT ?`,
      [...params, limit]
    );
  }

  /**
   * Row counts per value of one breakdown. `dimension` must be a key of
   * BREAKDOWNS — the grouping SQL never comes from the caller.
   */
  countsBy(dimension, where, params, { limit = 50 } = {}) {
    const breakdown = BREAKDOWNS[dimension];
    if (!breakdown) throw new Error(`Unknown breakdown "${dimension}".`);
    return this.rows(
      `SELECT ${breakdown.expr} AS bucket, COUNT(DISTINCT rp.id) AS count
         ${PROPOSAL_FROM}
         ${breakdown.join || ''}
         ${where}
        GROUP BY bucket
        HAVING bucket IS NOT NULL
        ORDER BY count DESC, bucket
        LIMIT ?`,
      [...params, limit]
    );
  }

  /** Filed submissions and their budget per period (core/analytics TREND_GROUPS). */
  trend(grouping, where, params) {
    return this.rows(
      `SELECT ${periodExpr(grouping, FILED_AT_EXPR)} AS period, COUNT(*) AS count, SUM(rp.budget) AS budget
         ${PROPOSAL_FROM}
         ${where}
        GROUP BY period
        ORDER BY period`,
      params
    );
  }

  departmentNames() {
    return this.rows(
      'SELECT DISTINCT d.name FROM departments d JOIN faculty i ON i.department_id = d.id ORDER BY d.name'
    );
  }

  /** The schools/colleges the departments roll up to — the School filter. */
  collegeNames() {
    return this.rows(
      `SELECT DISTINCT d.college FROM departments d
         JOIN faculty i ON i.department_id = d.id
        WHERE d.college IS NOT NULL AND d.college <> ''
        ORDER BY d.college`
    );
  }

  /** The roster behind the "Name of Presenter" dropdown. */
  presenterNames() {
    return this.rows('SELECT id, name FROM presenter_names ORDER BY name');
  }

  /**
   * Every faculty member's name and affiliation, for matching a presenter to
   * the profile that answers Campus and College of Presenter. A deleted
   * account is left out — it can no longer present anything.
   */
  facultyDirectory() {
    return this.rows(
      `SELECT f.id, f.first_name, f.middle_name, f.last_name,
              COALESCE(f.campus, d.campus) AS campus, d.college
         FROM faculty f
         LEFT JOIN departments d ON d.id = f.department_id
         LEFT JOIN users u ON u.id = f.user_id
        WHERE u.id IS NULL OR u.deleted_at IS NULL`
    );
  }

  // ── Submitted files ───────────────────────────────────────────────────────

  countDocuments(where, params, conn) {
    return this.value(
      `SELECT COUNT(DISTINCT rp.id) AS total
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
         LEFT JOIN proposal_documents pd ON pd.proposal_id = rp.id AND pd.doc_type IN ('proposal', 'complete_paper')
        ${where}`,
      params,
      conn
    );
  }

  findDocumentPage(where, params, { perPage, offset }, conn) {
    return this.rows(
      `WITH matched_documents AS (
         SELECT rp.id AS proposal_id, MAX(pd.id) AS document_id
           FROM research_proposals rp
           JOIN faculty f ON f.id = rp.instructor_id
           JOIN departments d ON d.id = f.department_id
           LEFT JOIN proposal_documents pd ON pd.proposal_id = rp.id AND pd.doc_type IN ('proposal', 'complete_paper')
          ${where}
          GROUP BY rp.id
       )
       SELECT COALESCE(pd.id, rp.id) AS document_id, pd.file_name, pd.file_path, pd.file_size, pd.file_type, pd.created_at AS uploaded_at,
              rp.id AS proposal_id, rp.instructor_id, rp.title, rp.submission_type, rp.stage, rp.status, rp.cycle_year, rp.quarter,
              ${DISPLAY_STAGE_EXPR} AS display_stage, ${RESEARCH_STATUS_EXPR} AS research_status,
              -- In-House Review (complete paper) fields: the study's own
              -- period and screening answers, plus the DOST Survey's
              -- proposal-level classification. NULL on the proposal track,
              -- which does not ask them.
              rp.start_date, rp.end_date, rp.is_ongoing_study, rp.is_published_study,
              (CASE WHEN COALESCE(rp.submission_type, 'proposal') <> 'complete_paper' AND rp.stage <> 'completed' AND rp.status <> 'completed' AND COALESCE(rp.progress_percent, 0) < 100 AND (rp.stage IN ('approved', 'ongoing') OR rp.is_ongoing_study = 1) THEN 1 ELSE 0 END) AS is_ongoing,
              (CASE WHEN EXISTS (SELECT 1 FROM tech_transfers tt WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_tech_transfer,
              (SELECT tt.id FROM tech_transfers tt
                WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL
                ORDER BY tt.updated_at DESC, tt.id DESC LIMIT 1) AS tech_transfer_id,
              (CASE WHEN EXISTS (SELECT 1 FROM research_policy_utilizations rpu WHERE rpu.proposal_id = rp.id AND rpu.deleted_at IS NULL) OR EXISTS (SELECT 1 FROM policies pol WHERE pol.source_proposal_id = rp.id AND pol.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_policy,
              (CASE WHEN EXISTS (SELECT 1 FROM commercialization_records cr WHERE cr.proposal_id = rp.id AND cr.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_commercialization,
              (SELECT cr.id FROM commercialization_records cr
                WHERE cr.proposal_id = rp.id AND cr.deleted_at IS NULL
                ORDER BY cr.updated_at DESC, cr.id DESC LIMIT 1) AS commercialization_id,
              (CASE WHEN EXISTS (SELECT 1 FROM publications pub WHERE pub.proposal_id = rp.id AND pub.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_publication,
              (SELECT pub.id FROM publications pub
                WHERE pub.proposal_id = rp.id AND pub.deleted_at IS NULL
                ORDER BY pub.publication_date DESC, pub.id DESC LIMIT 1) AS publication_id,
              (CASE WHEN EXISTS (SELECT 1 FROM dissemination_records dr WHERE dr.proposal_id = rp.id AND dr.type = 'conference_presentation' AND dr.deleted_at IS NULL) THEN 1 ELSE 0 END) AS has_presentation,
              (SELECT dr.id FROM dissemination_records dr
                WHERE dr.proposal_id = rp.id AND dr.type = 'conference_presentation' AND dr.deleted_at IS NULL
                ORDER BY dr.updated_at DESC, dr.id DESC LIMIT 1) AS presentation_id,
              COALESCE(
                rp.type_of_research,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'type_of_research' LIMIT 1)
              ) AS type_of_research,
              COALESCE(
                rp.urdea_agenda,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_goal' LIMIT 1),
                (SELECT CONCAT('SDG ', ps.sdg_number) FROM proposal_sdgs ps WHERE ps.proposal_id = rp.id LIMIT 1)
              ) AS urdea_agenda,
              COALESCE(
                rp.urdea_target,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_target' LIMIT 1),
                (SELECT ps.target_code FROM proposal_sdgs ps WHERE ps.proposal_id = rp.id AND ps.target_code IS NOT NULL LIMIT 1)
              ) AS urdea_target,
              COALESCE(
                rp.urdea_indicator,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_indicator' LIMIT 1),
                (SELECT ps.indicator_code FROM proposal_sdgs ps WHERE ps.proposal_id = rp.id AND ps.indicator_code IS NOT NULL LIMIT 1)
              ) AS urdea_indicator,
              COALESCE(
                rp.research_cluster,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'cluster' LIMIT 1)
              ) AS research_cluster,
              COALESCE(
                rp.priority_agenda,
                (SELECT GROUP_CONCAT(fo.label SEPARATOR ', ') FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'priority_agenda')
              ) AS priority_agenda,
              COALESCE(
                rp.socioeconomic_objective,
                (SELECT fo.label FROM proposal_form_options pfo JOIN form_options fo ON fo.id = pfo.option_id WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'socioeconomic_objective' LIMIT 1)
              ) AS socioeconomic_objective,
              -- The Research Hearing fields off the R&D Proposal form
              -- (migration 014): who presents, from where, and the free-text
              -- proponents list. Proposals only — a complete paper leaves
              -- them NULL and the client renders an em dash.
              rp.presenter_name, rp.presenter_campus, rp.presenter_college, rp.proponents,
              -- The Endorsement from the College Dean / External Campus
              -- Director is a second proposal_documents row (doc_type
              -- 'endorsement'), so it cannot come from the joined pd row —
              -- which is the submission file this list is keyed on.
              (SELECT pe.file_name FROM proposal_documents pe
                WHERE pe.proposal_id = rp.id AND pe.doc_type = 'endorsement'
                ORDER BY pe.created_at DESC LIMIT 1) AS endorsement_file_name,
              (SELECT pe.file_path FROM proposal_documents pe
                WHERE pe.proposal_id = rp.id AND pe.doc_type = 'endorsement'
                ORDER BY pe.created_at DESC LIMIT 1) AS endorsement_file_path,
              (SELECT pe.file_size FROM proposal_documents pe
                WHERE pe.proposal_id = rp.id AND pe.doc_type = 'endorsement'
                ORDER BY pe.created_at DESC LIMIT 1) AS endorsement_file_size,
              f.id AS faculty_id, f.first_name, f.middle_name, f.last_name, f.photo,
              f.academic_rank, f.employee_id, f.highest_degree, f.specialization,
              COALESCE(f.campus, d.campus) AS campus,
              d.name AS department, d.college, u.email,
              (SELECT GROUP_CONCAT(sa.name ORDER BY sa.sort_order SEPARATOR ', ')
                 FROM submission_authors sa
                WHERE sa.proposal_id = rp.id AND sa.author_role = 'co') AS co_authors,
              (SELECT GROUP_CONCAT(sa.instructor_id)
                 FROM submission_authors sa
                WHERE sa.proposal_id = rp.id AND sa.author_role = 'co' AND sa.instructor_id IS NOT NULL) AS co_author_instructor_ids
         FROM matched_documents matched
         JOIN research_proposals rp ON rp.id = matched.proposal_id
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
         LEFT JOIN users u ON u.id = f.user_id
         LEFT JOIN proposal_documents pd ON pd.id = matched.document_id
       ORDER BY rp.created_at DESC, rp.id DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset],
      conn
    );
  }

  /**
   * The per-person DOST Survey entries for a page of submissions.
   *
   * The In-House Review form repeats Highest Qualifications, Specialization,
   * Age, Sex, Time Spent and Source of Funding once per presenter, so these
   * are rows, not columns (migrations 016 and 050). Fetched for the whole
   * page in one statement rather than per row, and grouped in the service.
   */
  findDostEntriesForProposals(proposalIds) {
    if (!proposalIds.length) return Promise.resolve([]);
    return this.rows(
      `SELECT proposal_id, entry_role, sort_order, name, qualification, specialization,
              age, sex, time_spent_percent, source_of_funding,
              funding_amount_institution, funding_amount_other_gov, funding_amount_private,
              funding_amount_foreign, funding_amount_other_sources
         FROM proposal_dost_entries
        WHERE proposal_id IN (?)
        ORDER BY proposal_id, entry_role, sort_order, id`,
      [proposalIds]
    );
  }

  // ── Detail ────────────────────────────────────────────────────────────────

  findDetail(proposalId, conn) {
    return this.row(
      `SELECT rp.*, ${DISPLAY_STAGE_EXPR} AS display_stage, ${RESEARCH_STATUS_EXPR} AS research_status, i.first_name, i.last_name, i.academic_rank AS rank, d.name AS department,
              COALESCE(NULLIF(rp.presenter_campus, ''), NULLIF(i.campus, '')) AS monitoring_campus,
              u.email, u.id AS author_user_id
       FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       LEFT JOIN users u ON u.id = i.user_id
       WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId], conn
    );
  }

  findAuthorship(proposalId, instructorId, email = null, conn) {
    if (email) {
      return this.row(
        `SELECT id FROM submission_authors
          WHERE proposal_id = ?
            AND (instructor_id = ? OR (email IS NOT NULL AND LOWER(email) = LOWER(?)))`,
        [proposalId, instructorId, email], conn
      );
    }
    return this.row(
      'SELECT id FROM submission_authors WHERE proposal_id = ? AND instructor_id = ?',
      [proposalId, instructorId]
    );
  }

  /** Lock the mutable implementation state while a progress update is written. */
  findProgressStateForUpdate(proposalId, conn) {
    return this.row(
      `SELECT id, stage, status, submission_type, progress_percent
         FROM research_proposals
        WHERE id = ? AND deleted_at IS NULL
        FOR UPDATE`,
      [proposalId],
      conn
    );
  }

  /** All active user accounts for this proposal: lead author + tagged co-authors. */
  findAuthorUserIds(proposalId, conn) {
    return this.rows(
      `SELECT DISTINCT f.user_id, f.id AS instructor_id, CONCAT(f.first_name, ' ', f.last_name) AS name, u.email
         FROM (
           SELECT rp.instructor_id
             FROM research_proposals rp
            WHERE rp.id = ?
           UNION
           SELECT sa.instructor_id
             FROM submission_authors sa
            WHERE sa.proposal_id = ? AND sa.instructor_id IS NOT NULL
         ) authors
         JOIN faculty f ON f.id = authors.instructor_id
         JOIN users u ON u.id = f.user_id
        WHERE u.deleted_at IS NULL AND u.is_active = 1`,
      [proposalId, proposalId],
      conn
    );
  }

  findDocuments(proposalId) {
    return this.rows('SELECT * FROM proposal_documents WHERE proposal_id = ? ORDER BY created_at DESC', [proposalId]);
  }

  findAuthors(proposalId, conn) {
    return this.rows(
      `SELECT sa.*, f.photo
       FROM submission_authors sa
       LEFT JOIN faculty f ON f.id = sa.instructor_id
       WHERE sa.proposal_id = ? ORDER BY sa.sort_order`,
      [proposalId], conn
    );
  }

  findProgress(proposalId) {
    return this.rows('SELECT * FROM progress_updates WHERE proposal_id = ? ORDER BY created_at DESC', [proposalId]);
  }

  findReviews(proposalId) {
    return this.rows(
      `SELECT r.*, CONCAT(COALESCE(i.first_name,''), ' ', COALESCE(i.last_name,'')) AS reviewer_name
       FROM reviews r JOIN users u ON r.reviewer_id = u.id
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE r.proposal_id = ? ORDER BY r.created_at DESC`,
      [proposalId]
    );
  }

  countReviews(proposalId) {
    return this.value('SELECT COUNT(*) FROM reviews WHERE proposal_id = ?', [proposalId]);
  }

  findSdgs(proposalId) {
    return this.rows(
      'SELECT sdg_number, target_code, indicator_code FROM proposal_sdgs WHERE proposal_id = ? ORDER BY sdg_number',
      [proposalId]
    );
  }

  findDostEntries(proposalId) {
    return this.rows(
      'SELECT * FROM proposal_dost_entries WHERE proposal_id = ? ORDER BY entry_role, sort_order',
      [proposalId]
    );
  }

  /**
   * Full multi-select classification (migration 044). Joined rather than read
   * from the mirror columns so a proposal with several clusters or SDGs comes
   * back with all of them, and deactivated options still resolve — a retired
   * option stays readable on the proposals that picked it while it was live.
   */
  findSelectedOptions(proposalId) {
    return this.rows(
      `SELECT o.id, o.list_key, o.code, o.label, o.parent_id, o.is_active
         FROM proposal_form_options p
         JOIN form_options o ON o.id = p.option_id
        WHERE p.proposal_id = ?
        ORDER BY o.list_key, o.sort_order, o.id`,
      [proposalId]
    );
  }

  findIndicators(proposalId) {
    return this.rows('SELECT * FROM proposal_indicators WHERE proposal_id = ? AND deleted_at IS NULL', [proposalId]);
  }

  findMilestones(proposalId) {
    return this.rows(
      'SELECT * FROM proposal_milestones WHERE proposal_id = ? AND deleted_at IS NULL ORDER BY due_date',
      [proposalId]
    );
  }

  findBudgetLines(proposalId) {
    return this.rows('SELECT * FROM proposal_budget_lines WHERE proposal_id = ? AND deleted_at IS NULL', [proposalId]);
  }

  findExpenditures(proposalId) {
    return this.rows('SELECT * FROM proposal_expenditures WHERE proposal_id = ? AND deleted_at IS NULL', [proposalId]);
  }

  findEthics(proposalId) {
    return this.rows('SELECT * FROM proposal_ethics_reviews WHERE proposal_id = ?', [proposalId]);
  }

  findDissemination(proposalId) {
    return this.rows('SELECT * FROM dissemination_records WHERE proposal_id = ? AND deleted_at IS NULL', [proposalId]);
  }

  // ── Create ────────────────────────────────────────────────────────────────

  /** Always inserted as a draft; the submit gate decides whether to advance it. */
  async create(values, conn) {
    const result = await this.run(
      `INSERT INTO research_proposals
       (instructor_id,submission_type,cycle_year,quarter,presenter_name,presenter_campus,presenter_college,proponents,
        title,
        budget,funding_source,start_date,end_date,
        research_cluster,priority_agenda,socioeconomic_objective,
        type_of_research,urdea_agenda,urdea_target,urdea_indicator,
        is_ongoing_study,is_published_study,funding_eligible,future_plan_pathways,future_plans,venue,host,status,stage,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft','draft',NOW(),NOW())`,
      [
        values.instructorId, values.submissionType, values.cycleYear, values.quarter,
        values.presenterName, values.presenterCampus, values.presenterCollege, values.proponents,
        values.title,
        values.budget, values.fundingSource,
        values.startDate, values.endDate,
        values.researchCluster, values.priorityAgenda, values.socioeconomicObjective,
        values.typeOfResearch, values.urdeaAgenda, values.urdeaTarget, values.urdeaIndicator,
        values.isOngoingStudy, values.isPublishedStudy, values.fundingEligible,
        values.futurePlanPathways, values.futurePlans, values.venue, values.host,
      ],
      conn
    );
    return result.insertId;
  }

  /** The live complete paper already linked to this proposal, if any. */
  findLinkedPaper(proposalId, conn) {
    return this.row(
      `SELECT id, title, stage FROM research_proposals
        WHERE parent_proposal_id = ? AND submission_type = 'complete_paper' AND deleted_at IS NULL
        ORDER BY id LIMIT 1`,
      [proposalId], conn
    );
  }

  /** Every live complete paper started from this proposal. */
  findLinkedPaperIds(proposalId, conn) {
    return this.rows(
      `SELECT id, instructor_id FROM research_proposals
        WHERE parent_proposal_id = ? AND submission_type = 'complete_paper' AND deleted_at IS NULL`,
      [proposalId], conn
    );
  }

  setParentProposal(proposalId, parentId, conn) {
    return this.run(
      'UPDATE research_proposals SET parent_proposal_id = ? WHERE id = ?',
      [parentId, proposalId], conn
    );
  }

  findOwnerIdentity(instructorId, conn) {
    return this.row(
      `SELECT CONCAT(i.first_name,' ',i.last_name) AS name, u.email
         FROM faculty i LEFT JOIN users u ON u.id = i.user_id WHERE i.id = ?`,
      [instructorId],
      conn
    );
  }

  /** An active faculty account that may be linked as a proposal co-author. */
  findActiveFacultyIdentity(instructorId, conn) {
    return this.row(
      `SELECT f.id, CONCAT(f.first_name, ' ', f.last_name) AS name, u.email
         FROM faculty f
         JOIN users u ON u.id = f.user_id
        WHERE f.id = ? AND u.is_active = 1 AND u.deleted_at IS NULL`,
      [instructorId],
      conn
    );
  }

  findFacultyByName(name, conn) {
    const trimmed = (name || '').trim();
    if (!trimmed) return null;
    return this.row(
      `SELECT i.id, CONCAT(i.first_name, ' ', i.last_name) AS full_name, u.email
         FROM faculty i
         LEFT JOIN users u ON u.id = i.user_id
        WHERE TRIM(CONCAT(i.first_name, ' ', i.last_name)) = ?
           OR TRIM(CONCAT(i.last_name, ', ', i.first_name)) = ?
           OR TRIM(CONCAT(i.last_name, ' ', i.first_name)) = ?
        LIMIT 1`,
      [trimmed, trimmed, trimmed],
      conn
    );
  }

  findFacultyByEmail(email, conn) {
    const trimmed = (email || '').trim().toLowerCase();
    if (!trimmed) return null;
    return this.row(
      `SELECT i.id, CONCAT(i.first_name, ' ', i.last_name) AS full_name, u.email
         FROM faculty i
         JOIN users u ON u.id = i.user_id
        WHERE LOWER(u.email) = ?
        LIMIT 1`,
      [trimmed],
      conn
    );
  }

  insertAuthor(proposalId, author, conn) {
    return this.run(
      `INSERT INTO submission_authors
       (proposal_id, instructor_id, name, email, author_role, affiliation, sort_order, is_external)
       VALUES (?,?,?,?,?,?,?,?)`,
      [proposalId, author.instructor_id, author.name, author.email, author.author_role,
       author.affiliation, author.sort_order, author.is_external],
      conn
    );
  }

  insertDocument(proposalId, { docType, file }, conn) {
    return this.run(
      'INSERT INTO proposal_documents(proposal_id,doc_type,file_name,file_path,file_size,file_type,created_at) VALUES(?,?,?,?,?,?,NOW())',
      [proposalId, docType, file.originalname, `uploads/proposals/${file.filename}`, file.size, file.mimetype],
      conn
    );
  }

  // ── The submit gate ───────────────────────────────────────────────────────

  findSubmissionReadiness(proposalId, conn) {
    return this.row(
      `SELECT rp.title, rp.submission_type, rp.cycle_year, rp.quarter,
              rp.presenter_name, rp.presenter_campus, rp.presenter_college,
              rp.start_date, rp.end_date, rp.is_ongoing_study, rp.is_published_study,
              rp.research_cluster, rp.socioeconomic_objective,
              rp.type_of_research, rp.urdea_agenda,
              i.first_name, i.last_name, i.department_id
         FROM research_proposals rp
         JOIN faculty i ON i.id = rp.instructor_id
        WHERE rp.id = ?`,
      [proposalId],
      conn
    );
  }

  /**
   * Presenter #1's DOST Survey row, used by the submit gate. The In-House
   * Review form stars every one of these for the first presenter, so a
   * submission missing any of them is incomplete.
   */
  findFirstPresenterEntry(proposalId, conn) {
    return this.row(
      `SELECT name, qualification, specialization, age, sex, time_spent_percent, source_of_funding
         FROM proposal_dost_entries
        WHERE proposal_id = ? AND entry_role = 'presenter'
        ORDER BY sort_order LIMIT 1`,
      [proposalId],
      conn
    );
  }

  async countLeadAuthors(proposalId, conn) {
    const row = await this.row(
      `SELECT COUNT(*) AS leadCount FROM submission_authors WHERE proposal_id = ? AND author_role = 'lead'`,
      [proposalId],
      conn
    );
    return Number(row.leadCount);
  }

  async countDocumentsOfType(proposalId, docType, conn) {
    const row = await this.row(
      'SELECT COUNT(*) AS docCount FROM proposal_documents WHERE proposal_id = ? AND doc_type = ?',
      [proposalId, docType],
      conn
    );
    return Number(row.docCount);
  }

  markSubmitted(proposalId, conn) {
    return this.run(
      `UPDATE research_proposals SET status='submitted', stage='submitted', stage_changed_at=NOW(), submitted_at=NOW(), updated_at=NOW() WHERE id=?`,
      [proposalId],
      conn
    );
  }

  // ── Reference codes ───────────────────────────────────────────────────────
  // All three take the caller's transaction connection: the FOR UPDATE below
  // only holds its range lock for the life of that transaction.

  /** The fields that decide whether a proposal still needs a code. */
  findForReferenceCode(proposalId, conn) {
    return this.row(
      `SELECT reference_code, submission_type, cycle_year, quarter
       FROM research_proposals WHERE id = ?`,
      [proposalId],
      conn
    );
  }

  /**
   * Highest sequence minted under a code prefix, range-locking that slice of
   * the unique index so two concurrent submissions cannot mint the same one.
   */
  findMaxReferenceSeq(prefix, conn) {
    return this.row(
      `SELECT MAX(CAST(SUBSTRING_INDEX(reference_code, '-', -1) AS UNSIGNED)) AS maxSeq
       FROM research_proposals
      WHERE reference_code LIKE CONCAT(?, '%')
      FOR UPDATE`,
      [prefix],
      conn
    );
  }

  setReferenceCode(proposalId, code, conn) {
    return this.run(
      'UPDATE research_proposals SET reference_code = ? WHERE id = ?',
      [code, proposalId],
      conn
    );
  }

  // ── Update ────────────────────────────────────────────────────────────────

  findEditable(proposalId) {
    return this.row(
      'SELECT id, instructor_id, status, stage, submission_type, progress_percent FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
      [proposalId]
    );
  }

  update(proposalId, setClauses, params, conn) {
    return this.run(
      `UPDATE research_proposals SET ${setClauses.join(',')} WHERE id=? AND deleted_at IS NULL`,
      [...params, proposalId],
      conn
    );
  }

  // ── Resubmission ──────────────────────────────────────────────────────────

  findDraftForUpdate(proposalId, conn) {
    return this.row(
      'SELECT id, instructor_id, status, stage, cycle_year, quarter, submission_type FROM research_proposals WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
      [proposalId],
      conn
    );
  }

  /** The stage the most recent "revise" decision was taken at. */
  findLastRevisionStage(proposalId, conn) {
    return this.row(
      `SELECT stage FROM reviews
         WHERE proposal_id = ? AND decision = 'revise'
         ORDER BY created_at DESC, id DESC LIMIT 1`,
      [proposalId],
      conn
    );
  }

  applySubmission(proposalId, { status, stage }, conn) {
    return this.run(
      `UPDATE research_proposals SET status=?, stage=?, stage_changed_at=NOW(), submitted_at=NOW(), updated_at=NOW()
       WHERE id=? AND deleted_at IS NULL`,
      [status, stage, proposalId],
      conn
    );
  }

  // ── Stage changes ─────────────────────────────────────────────────────────

  findStage(proposalId, conn) {
    return this.row(
      'SELECT submission_type, stage, instructor_id FROM research_proposals WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
      [proposalId],
      conn
    );
  }

  /**
   * Reopening is a decision like any other and is recorded as one, so the
   * proposal's own history shows who reversed the rejection and why.
   */
  recordDecision({ proposalId, reviewerId, action, stage, comments }, conn) {
    return this.run(
      'INSERT INTO reviews(proposal_id,reviewer_id,decision,stage,comments,created_at) VALUES(?,?,?,?,?,NOW())',
      [proposalId, reviewerId, action, stage, comments],
      conn
    );
  }

  applyStageChange(proposalId, { status, stage, approvedAt, completedAt }, conn) {
    return this.run(
      `UPDATE research_proposals SET status=?, stage=?, stage_changed_at=NOW(),
       approved_at=CASE WHEN ? IS NOT NULL THEN ? ELSE approved_at END,
       completed_at=CASE WHEN ? IS NOT NULL THEN ? ELSE completed_at END,
       progress_percent=CASE WHEN ? = 'completed' THEN 100 ELSE progress_percent END,
       is_ongoing_study=CASE WHEN ? = 'completed' THEN 0 ELSE is_ongoing_study END,
       updated_at=NOW() WHERE id=? AND deleted_at IS NULL`,
      [status, stage, approvedAt, approvedAt, completedAt, completedAt, stage, stage, proposalId],
      conn
    );
  }

  /** The proponent's contact details, for the status-change notification. */
  findProponentContact(proposalId) {
    return this.row(
      `SELECT rp.title, i.user_id, u.email,
              CONCAT(i.first_name,' ',i.last_name) AS full_name
         FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id = i.id
         JOIN users u ON i.user_id = u.id
        WHERE rp.id = ?`,
      [proposalId]
    );
  }

  softDelete(proposalId, conn) {
    return this.run('UPDATE research_proposals SET deleted_at=NOW() WHERE id=?', [proposalId], conn);
  }

  /**
   * Retire a deleted study's research outputs with it (migration 118 did the
   * same for studies deleted earlier). Policy documents only cite a study, so
   * they stay.
   */
  async softDeleteOutputs(proposalId, conn) {
    for (const table of OUTPUT_TABLES) {
      await this.run(
        `UPDATE ${table} SET deleted_at = NOW() WHERE proposal_id = ? AND deleted_at IS NULL`,
        [proposalId], conn
      );
    }
  }

  // ── Notification targets ──────────────────────────────────────────────────

  findManagerContacts() {
    return this.rows(
      `SELECT u.email, i.first_name, i.last_name
         FROM users u
         LEFT JOIN faculty i ON i.user_id = u.id
        WHERE u.role IN ('admin','coordinator') AND u.is_active = 1`
    );
  }

  findTitle(proposalId) {
    return this.row('SELECT title FROM research_proposals WHERE id = ?', [proposalId]);
  }

  findProponentName(instructorId) {
    return this.row(
      `SELECT CONCAT(i.first_name,' ',i.last_name) AS full_name FROM faculty i WHERE i.id = ?`,
      [instructorId]
    );
  }

  // ── Classification (SDGs, form options, DOST survey) ──────────────────────

  clearSdgs(proposalId, conn) {
    return this.run('DELETE FROM proposal_sdgs WHERE proposal_id = ?', [proposalId], conn);
  }

  insertSdg(proposalId, { number, target, indicator }, conn) {
    return this.run(
      'INSERT INTO proposal_sdgs (proposal_id, sdg_number, target_code, indicator_code) VALUES (?, ?, ?, ?)',
      [proposalId, number, target, indicator],
      conn
    );
  }

  clearFormOptions(proposalId, listKey, conn) {
    return this.run(
      'DELETE FROM proposal_form_options WHERE proposal_id = ? AND list_key = ?',
      [proposalId, listKey],
      conn
    );
  }

  findValidOptionIds(listKey, ids, conn) {
    return this.rows(
      'SELECT id FROM form_options WHERE list_key = ? AND id IN (?)',
      [listKey, ids],
      conn
    );
  }

  linkFormOption(proposalId, optionId, listKey, conn) {
    return this.run(
      'INSERT IGNORE INTO proposal_form_options (proposal_id, option_id, list_key) VALUES (?, ?, ?)',
      [proposalId, optionId, listKey],
      conn
    );
  }

  findFirstSelectedLabel(proposalId, listKey, conn) {
    return this.row(
      `SELECT o.label FROM proposal_form_options p
         JOIN form_options o ON o.id = p.option_id
        WHERE p.proposal_id = ? AND p.list_key = ?
        ORDER BY o.sort_order, o.id LIMIT 1`,
      [proposalId, listKey],
      conn
    );
  }

  findAllSelectedLabels(proposalId, listKey, conn) {
    return this.rows(
      `SELECT o.label FROM proposal_form_options p
         JOIN form_options o ON o.id = p.option_id
        WHERE p.proposal_id = ? AND p.list_key = ?
        ORDER BY o.sort_order, o.id`,
      [proposalId, listKey],
      conn
    );
  }

  setMirrorColumn(proposalId, column, label, conn) {
    return this.run(
      `UPDATE research_proposals SET ${column} = ? WHERE id = ?`,
      [label, proposalId],
      conn
    );
  }

  findSelectedSdgOptions(proposalId, conn) {
    return this.rows(
      `SELECT o.id, o.list_key, o.code, o.parent_id FROM proposal_form_options p
         JOIN form_options o ON o.id = p.option_id
        WHERE p.proposal_id = ? AND p.list_key IN ('sdg_goal', 'sdg_target', 'sdg_indicator')
        ORDER BY o.sort_order, o.id`,
      [proposalId],
      conn
    );
  }

  clearDostEntries(proposalId, entryRole, conn) {
    return this.run(
      'DELETE FROM proposal_dost_entries WHERE proposal_id = ? AND entry_role = ?',
      [proposalId, entryRole],
      conn
    );
  }

  insertDostEntry(proposalId, entryRole, entry, conn) {
    return this.run(
      `INSERT INTO proposal_dost_entries
       (proposal_id, entry_role, sort_order, name, qualification, specialization, age, sex, time_spent_percent,
        source_of_funding, funding_amount_institution, funding_amount_other_gov,
        funding_amount_private, funding_amount_foreign, funding_amount_other_sources, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW())`,
      [proposalId, entryRole, entry.sortOrder, entry.name, entry.qualification,
       entry.specialization, entry.age, entry.sex, entry.timeSpentPercent,
       entry.sourceOfFunding, entry.fundingAmountInstitution, entry.fundingAmountOtherGov,
       entry.fundingAmountPrivate, entry.fundingAmountForeign, entry.fundingAmountOtherSources],
      conn
    );
  }
}

module.exports = new ProposalRepository();
