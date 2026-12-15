const { SUBMISSION_TYPES, STAGE_STATUS } = require('../constants/workflow');
const { countsAsDisseminated } = require('./dissemination');
const { PUBLISHED } = require('./publication');
const { buildFilters } = require('../core/filters');
const { BadRequestError } = require('../core/AppError');
const { isScoped, scopedInstructorId, isOrgScoped, orgScopeSql } = require('../utils/scope');

/**
 * The one definition of how research_proposals can be filtered.
 *
 * The Research list, Monitoring & Evaluation and Reports each used to build
 * this WHERE clause themselves, and disagreed: Monitoring's campus was the
 * presenter's campus, Reports' was the proponent's profile campus, and the
 * Research list's "School" was departments.college. They now all read this
 * spec, so the same filter means the same rows on every page.
 *
 * Aliases the SQL assumes: rp = research_proposals, f = faculty,
 * d = departments. Every query using the spec must join all three.
 */

const STAGES = Object.keys(STAGE_STATUS);
const STATUSES = [...new Set(Object.values(STAGE_STATUS))];

/** Stages where a submission waits on the office — "stale" past STALE_DAYS. */
const ACTIVE_STAGES = ['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred'];
const STALE_DAYS = 30;

/**
 * Where a submission is from. The presenter's campus/school as answered on the
 * form wins; the proponent's profile is the fallback for records filed before
 * those questions existed (migrations 069–072 moved schools onto the form).
 */
const CAMPUS_EXPR  = "COALESCE(NULLIF(rp.presenter_campus, ''), NULLIF(f.campus, ''))";
const COLLEGE_EXPR = "COALESCE(NULLIF(rp.presenter_college, ''), NULLIF(d.college, ''))";

/** The date a submission is filed under: when it was submitted, or created for drafts. */
const FILED_AT_EXPR = 'COALESCE(rp.submitted_at, rp.created_at)';

/**
 * A presentation that is not a proposal's own hearing. A presentation linked to
 * a proposal whose research is not finished records the proposal hearing, which
 * is not a research output; one on a complete paper, on a proposal that is
 * completed or at 100%, or on no research at all is an output.
 * Mirrors the Presented tag rule in the client research lists.
 *
 * @param {string} alias - the dissemination_records alias
 */
const notHearingPresentation = (alias) => `NOT EXISTS (SELECT 1 FROM research_proposals hp
  WHERE hp.id = ${alias}.proposal_id
    AND COALESCE(hp.submission_type, 'proposal') = 'proposal'
    AND hp.stage <> 'completed' AND hp.status <> 'completed'
    AND COALESCE(hp.progress_percent, 0) < 100)`;

const LINKED_PRESENTATIONS = `FROM dissemination_records dr
  WHERE dr.proposal_id = rp.id AND dr.type = 'conference_presentation' AND dr.deleted_at IS NULL`;

const PRESENTED_COMPLETE_PAPER = `(
  rp.submission_type = 'complete_paper'
  AND rp.stage IN ('draft', 'review_completed')
  AND EXISTS (SELECT 1 ${LINKED_PRESENTATIONS} AND ${countsAsDisseminated('dr')})
)`;

/**
 * A complete paper still with ORME: submitted, at its hearing or in-house
 * review, or deferred or returned there. It has not been accepted, so it does
 * not show the Presented or Published pathway, nor match those filters.
 */
const PAPER_IN_REVIEW_STAGES = ['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred', 'revision'];
const notPaperInReview = (alias = 'rp') =>
  `NOT (COALESCE(${alias}.submission_type, 'proposal') = 'complete_paper' AND ${alias}.stage IN (${PAPER_IN_REVIEW_STAGES.map(s => "'" + s + "'").join(', ')}))`;

/**
 * A proposal still sitting in draft whose work was already presented reads as
 * Ongoing, not Draft: presented work is research under way until its complete
 * paper comes in. It shows the Presented outcome badge beside that stage, as
 * any presented project past drafting does.
 */
const PRESENTED_DRAFT_PROPOSAL = `(
  COALESCE(rp.submission_type, 'proposal') = 'proposal'
  AND rp.stage = 'draft'
  AND EXISTS (SELECT 1 ${LINKED_PRESENTATIONS} AND ${countsAsDisseminated('dr')})
)`;

/**
 * A complete paper with a published journal article is Published, whether its
 * stored stage is draft, review completed or completed (accepted research).
 * Published outranks Presented: a paper is usually presented before it is
 * published, so the later milestone wins.
 */
const DISPLAY_STAGE_EXPR = `CASE
  WHEN rp.submission_type = 'complete_paper' AND rp.stage IN ('draft', 'review_completed', 'completed') AND EXISTS (
    SELECT 1 FROM publications p
    WHERE p.proposal_id = rp.id AND p.deleted_at IS NULL AND p.publication_status = '${PUBLISHED}'
  ) THEN 'published'
  WHEN ${PRESENTED_COMPLETE_PAPER} THEN 'presented'
  WHEN ${PRESENTED_DRAFT_PROPOSAL} THEN 'ongoing'
  ELSE rp.stage
END`;

/**
 * A complete paper that was presented (or published) is finished as far as
 * monitoring is concerned, even while its stored stage is still draft. The
 * M&E Officer's views show it as Presented/Published at 100%.
 */
const MONITORING_PROGRESS_EXPR = `CASE
  WHEN rp.submission_type = 'complete_paper' AND (${DISPLAY_STAGE_EXPR}) IN ('presented', 'published') THEN 100
  ELSE rp.progress_percent
END`;

/**
 * A finished complete paper: accepted as completed research, or already
 * presented or published. It is past review and is not evaluated: the
 * review queue leaves it out and the M&E Officer cannot record evaluations.
 */
const FINISHED_PAPER_EXPR = `(rp.submission_type = 'complete_paper'
  AND (rp.stage = 'completed' OR (${DISPLAY_STAGE_EXPR}) IN ('presented', 'published')))`;

/** The same rule for a row that carries submission_type, stage and display_stage. */
function isFinishedPaper(row) {
  return row?.submission_type === 'complete_paper'
    && (row.stage === 'completed' || ['presented', 'published'].includes(row.display_stage));
}

/**
 * A record's Status as the research lists show and filter it. A complete paper
 * reads its own stage until ORME accepts it (draft shows as Saved, then
 * submitted, in review, not accepted). Once accepted it reads Presented &
 * Published when it has both a published publication and a presented
 * conference talk, else Published, else Presented, else Completed. A proposal's Status is its display stage.
 *
 * This is the label only. Workflow rules — the review queue, whether a paper
 * is finished (FINISHED_PAPER_EXPR), evaluations — keep reading the stage.
 */
const RESEARCH_STATUS_EXPR = `CASE
  WHEN rp.submission_type = 'complete_paper' THEN CASE
    WHEN rp.stage <> 'completed' THEN rp.stage
    WHEN EXISTS (
      SELECT 1 FROM publications p
      WHERE p.proposal_id = rp.id AND p.deleted_at IS NULL AND p.publication_status = '${PUBLISHED}'
    ) AND EXISTS (SELECT 1 ${LINKED_PRESENTATIONS} AND ${countsAsDisseminated('dr')}) THEN 'presented_published'
    WHEN EXISTS (
      SELECT 1 FROM publications p
      WHERE p.proposal_id = rp.id AND p.deleted_at IS NULL AND p.publication_status = '${PUBLISHED}'
    ) THEN 'published'
    WHEN EXISTS (SELECT 1 ${LINKED_PRESENTATIONS} AND ${countsAsDisseminated('dr')}) THEN 'presented'
    ELSE 'completed'
  END
  ELSE ${DISPLAY_STAGE_EXPR}
END`;

const FUNDING_SOURCES = ['institution', 'other_gov', 'private', 'foreign', 'other_sources'];

const POTENTIAL_FLAGS = {
  funding_eligible:            'rp.funding_eligible',
  tech_transfer_potential:     'rp.tech_transfer_potential',
  commercialization_potential: 'rp.commercialization_potential',
};

/**
 * A classification list the form stores as form_options selections
 * (migration 044) and mirrors into a single legacy column. Matches either, so
 * records filed before the multi-select still filter correctly.
 */
function formOptionMatch(listKey, legacyColumn) {
  return {
    type: 'string',
    matchRepeat: 2,
    match: ph => `(EXISTS (SELECT 1 FROM proposal_form_options pfo
                             JOIN form_options fo ON fo.id = pfo.option_id
                            WHERE pfo.proposal_id = rp.id AND pfo.list_key = '${listKey}'
                              AND fo.label IN (${ph}))
                   OR ${legacyColumn} IN (${ph}))`,
  };
}

/**
 * The proposal already has its own accepted complete paper (Start Complete
 * Paper links them). The paper then stands for the finished project, so the
 * proposal is not counted under Complete Papers a second time.
 */
const HAS_ACCEPTED_PAPER = `EXISTS (SELECT 1 FROM research_proposals cp
  WHERE cp.parent_proposal_id = rp.id AND cp.submission_type = 'complete_paper'
    AND cp.deleted_at IS NULL AND (cp.stage = 'completed' OR cp.status = 'completed'))`;

/**
 * One study, counted once: a proposal whose own complete paper was accepted is
 * the same study as that paper, so counts and lists take the paper and leave
 * the proposal out (Dashboard, Monitoring, Analytics, the Research list).
 */
const COUNTED_ONCE = `NOT (COALESCE(rp.submission_type, 'proposal') = 'proposal' AND ${HAS_ACCEPTED_PAPER})`;

const PROPOSAL_FILTERS = {
  search: {
    type: 'text',
    columns: ['rp.title', 'rp.reference_code', 'rp.presenter_name', "CONCAT(f.first_name, ' ', f.last_name)"],
    additionalPredicates: query => String(query.track).trim() === 'presentation'
      ? [`EXISTS (SELECT 1 ${LINKED_PRESENTATIONS} AND dr.instructor_id = rp.instructor_id AND dr.title LIKE ?)`]
      : [],
  },
  stage:           { type: 'enum', column: 'rp.stage', values: STAGES },
  // "pending_review" is the dashboard's name for work waiting to be picked up.
  status:          { type: 'enum', column: 'rp.status', values: STATUSES, aliases: { pending_review: 'submitted' } },
  submission_type: {
    type: 'enum',
    values: SUBMISSION_TYPES,
    // A proposal stays a proposal until its In-House Review is finished: only
    // its accepted complete paper completes it (and then the paper stands for it).
    match: ph => `(
      COALESCE(rp.submission_type, 'proposal') IN (${ph})
      AND NOT (COALESCE(rp.submission_type, 'proposal') = 'proposal' AND ${HAS_ACCEPTED_PAPER})
    )`,
  },
  cycle_year:      { type: 'int', column: 'rp.cycle_year', min: 2000, max: 2100 },
  quarter:         { type: 'int', column: 'rp.quarter', min: 1, max: 4 },
  // Calendar year the record was created — the Reports page's year.
  year:            { type: 'int', column: 'YEAR(rp.created_at)', min: 2000, max: 2100 },
  campus:          { type: 'string', column: CAMPUS_EXPR },
  college:         { type: 'string', column: COLLEGE_EXPR },
  department:      { type: 'string', column: 'd.name' },
  // The proponent's program (migration 082) and academic rank, from their profile.
  program: {
    type: 'string',
    match: ph => `EXISTS (SELECT 1 FROM programs pg WHERE pg.id = f.program_id AND pg.name IN (${ph}))`,
  },
  academic_rank:   { type: 'string', column: 'f.academic_rank' },
  cluster:                 formOptionMatch('cluster', 'rp.research_cluster'),
  priority_agenda:         formOptionMatch('priority_agenda', 'rp.priority_agenda'),
  socioeconomic_objective: formOptionMatch('socioeconomic_objective', 'rp.socioeconomic_objective'),
  type_of_research: { type: 'string', column: 'rp.type_of_research' },
  // The SDG goal, by name. It is stored three ways — the urdea_agenda mirror
  // column, an sdg_goal form option (migration 044), and the legacy
  // proposal_sdgs number — so match any of them, as the list's SDG column reads them.
  sdg: {
    type: 'string',
    matchRepeat: 3,
    match: ph => `(rp.urdea_agenda IN (${ph})
                   OR EXISTS (SELECT 1 FROM proposal_form_options pfo
                                JOIN form_options fo ON fo.id = pfo.option_id
                               WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'sdg_goal'
                                 AND fo.label IN (${ph}))
                   OR EXISTS (SELECT 1 FROM proposal_sdgs ps
                               WHERE ps.proposal_id = rp.id AND CONCAT('SDG ', ps.sdg_number) IN (${ph})))`,
  },
  category: {
    type: 'int', min: 1,
    match: ph => `EXISTS (SELECT 1 FROM proposal_categories pc WHERE pc.proposal_id = rp.id AND pc.category_id IN (${ph}))`,
  },
  // Funding already received, per the DOST survey entries of any presenter.
  funding_source: {
    type: 'enum', values: FUNDING_SOURCES,
    match: ph => `EXISTS (SELECT 1 FROM proposal_dost_entries pde
                           WHERE pde.proposal_id = rp.id AND pde.source_of_funding IN (${ph}))`,
  },
  // Forward-looking potential — a proposal carrying ANY of the chosen tags.
  tags:               { type: 'anyFlag', flags: POTENTIAL_FLAGS },
  is_ongoing_study:   { type: 'bool', column: 'rp.is_ongoing_study' },
  is_published_study: { type: 'bool', column: 'rp.is_published_study' },
  filed:  { type: 'dateRange', column: FILED_AT_EXPR, from: 'date_from', to: 'date_to' },
  budget: { type: 'range', column: 'rp.budget', min: 'budget_min', max: 'budget_max' },
  stale: {
    type: 'toggle',
    sql: `rp.stage IN (${ACTIVE_STAGES.map(() => '?').join(', ')})
          AND DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) > ?`,
    params: [...ACTIVE_STAGES, STALE_DAYS],
  },
  track: {
    type: 'custom',
    build(raw) {
      const val = String(raw).trim();
      if (!val || val === 'all') return null;
      const TRACK_MAP = {
        // A complete paper is finished research, never ongoing. An approved
        // proposal is not ongoing yet: it joins once it is marked Ongoing.
        ongoing: `((rp.stage = "ongoing" OR rp.is_ongoing_study = 1 OR ${PRESENTED_DRAFT_PROPOSAL}) AND COALESCE(rp.submission_type, "proposal") <> "complete_paper" AND NOT ${HAS_ACCEPTED_PAPER})`,
        tech_transfer: '(EXISTS (SELECT 1 FROM tech_transfers tt WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL))',
        policy: '(EXISTS (SELECT 1 FROM research_policy_utilizations rpu WHERE rpu.proposal_id = rp.id AND rpu.deleted_at IS NULL) OR EXISTS (SELECT 1 FROM policies pol WHERE pol.source_proposal_id = rp.id))',
        funding: 'rp.funding_eligible = 1',
        commercialization: '(EXISTS (SELECT 1 FROM commercialization_records cr WHERE cr.proposal_id = rp.id AND cr.deleted_at IS NULL))',
        publication: '(EXISTS (SELECT 1 FROM publications pub WHERE pub.proposal_id = rp.id AND pub.deleted_at IS NULL))',
        presentation: `EXISTS (SELECT 1 ${LINKED_PRESENTATIONS})`,
      };
      const sql = TRACK_MAP[val];
      if (!sql) throw new BadRequestError(`Invalid track: ${val}. Must be one of all, ${Object.keys(TRACK_MAP).join(', ')}.`);
      return { sql, params: [] };
    },
  },
};

/**
 * The conditions for a filtered query over proposals or a record that hangs off
 * one (budget lines, expenditures, progress updates — anything joined to rp):
 * the fixed `base` conditions, then the caller's role scope, then their
 * filters. Scope comes first and is not a filter key, so no query parameter can
 * widen it — a faculty member asking for someone else's rows only narrows their
 * own set further.
 *
 * @returns {{ conditions: string[], params: any[] }}
 */
function recordConditions(user, spec, query, { base = [], omit } = {}) {
  const conditions = [...base];
  const params = [];
  if (isScoped(user)) {
    // A linked co-author sees the proposal too — that avoids duplicate uploads
    // when a lead author tags them as a co-author.
    conditions.push('(rp.instructor_id = ? OR EXISTS (SELECT 1 FROM submission_authors sa WHERE sa.proposal_id = rp.id AND sa.instructor_id = ?))');
    const instId = scopedInstructorId(user);
    params.push(instId, instId);
  }
  // A coordinator or executive limited to a campus or college (migration 085).
  if (isOrgScoped(user)) {
    const scope = orgScopeSql(user, 'rp.instructor_id');
    conditions.push(scope.sql);
    params.push(...scope.params);
  }
  const filters = buildFilters(spec, query, { omit });
  return { conditions: [...conditions, ...filters.conditions], params: [...params, ...filters.params] };
}

/** recordConditions for research_proposals itself. */
function proposalConditions(user, query, options = {}) {
  return recordConditions(user, PROPOSAL_FILTERS, query, { ...options, base: ['rp.deleted_at IS NULL'] });
}

/** A subset of PROPOSAL_FILTERS, for a module whose records filter by their proposal's fields. */
function pickProposalFilters(keys) {
  return Object.fromEntries(keys.map(k => {
    if (!PROPOSAL_FILTERS[k]) throw new Error(`No proposal filter "${k}".`);
    return [k, PROPOSAL_FILTERS[k]];
  }));
}

module.exports = {
  HAS_ACCEPTED_PAPER,
  COUNTED_ONCE,
  PROPOSAL_FILTERS,
  recordConditions,
  proposalConditions,
  pickProposalFilters,
  STAGES,
  STATUSES,
  ACTIVE_STAGES,
  STALE_DAYS,
  CAMPUS_EXPR,
  COLLEGE_EXPR,
  FILED_AT_EXPR,
  LINKED_PRESENTATIONS,
  notHearingPresentation,
  PAPER_IN_REVIEW_STAGES,
  notPaperInReview,
  PRESENTED_COMPLETE_PAPER,
  DISPLAY_STAGE_EXPR,
  RESEARCH_STATUS_EXPR,
  PRESENTED_DRAFT_PROPOSAL,
  MONITORING_PROGRESS_EXPR,
  FINISHED_PAPER_EXPR,
  isFinishedPaper,
  FUNDING_SOURCES,
  POTENTIAL_FLAGS,
};
