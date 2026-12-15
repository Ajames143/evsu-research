const outputs = require('../repositories/researchOutputRepository');
const { parsePagination, buildMeta } = require('../core/pagination');
const { isScoped, scopedInstructorId, isOrgScoped, orgScopeSql, isManager } = require('../utils/scope');
const { PUBLIC_STATUSES } = require('../domain/policy');
const { notHearingPresentation } = require('../domain/proposalFilters');

const TRACKS = ['presentation', 'tech_transfer', 'commercialization', 'policy'];


async function list(user, query) {
  const sources = [];
  const sourceParams = [];
  const addSource = (select, owner, { coAuthors = false, institutional = false } = {}) => {
    if (isScoped(user)) {
      const facultyId = scopedInstructorId(user);
      const shared = coAuthors ? ' OR EXISTS (SELECT 1 FROM submission_authors sa WHERE sa.proposal_id = rp.id AND sa.instructor_id = ?)' : '';
      select += ` AND (${owner} = ?${shared})`;
      sourceParams.push(facultyId);
      if (coAuthors) sourceParams.push(facultyId);
    } else if (isOrgScoped(user)) {
      const scope = orgScopeSql(user, owner);
      select += institutional ? ` AND (${scope.sql} OR (p.source_proposal_id IS NULL AND p.status = 'active'))` : ` AND ${scope.sql}`;
      sourceParams.push(...scope.params);
    }
    sources.push(select);
  };

  addSource(`SELECT 'presentation' AS track, 'presentation' AS record_type, d.id, d.title, d.instructor_id,
      d.conference_status AS status, COALESCE(d.event_date, DATE(d.created_at)) AS output_date
    FROM dissemination_records d WHERE d.deleted_at IS NULL AND d.type = 'conference_presentation'
      AND ${notHearingPresentation('d')}`, 'd.instructor_id');
  addSource(`SELECT 'tech_transfer', 'tech_transfer', t.id, t.title, t.instructor_id, t.stage,
      COALESCE(t.agreement_date, t.ip_grant_date, t.ip_filing_date, DATE(t.created_at))
    FROM tech_transfers t WHERE t.deleted_at IS NULL`, 't.instructor_id');
  addSource(`SELECT 'commercialization', 'commercialization', c.id, c.product_name, c.instructor_id, c.stage,
      COALESCE(c.launch_date, DATE(c.created_at))
    FROM commercialization_records c WHERE c.deleted_at IS NULL`, 'c.instructor_id');
  addSource(`SELECT 'policy', 'utilization', u.id, u.title, rp.instructor_id, u.stage,
      COALESCE(u.stage_date, DATE(u.created_at))
    FROM research_policy_utilizations u JOIN research_proposals rp ON rp.id = u.proposal_id
    WHERE u.deleted_at IS NULL AND rp.deleted_at IS NULL`, 'rp.instructor_id', { coAuthors: true });
  if (!isManager(user)) sourceParams.push(...PUBLIC_STATUSES);
  const policyVisibility = isManager(user) ? '' : `AND p.status IN (${PUBLIC_STATUSES.map(() => '?').join(', ')})`;
  addSource(`SELECT 'policy', 'policy', p.id, p.title, rp.instructor_id, p.status,
      COALESCE(p.effective_date, DATE(p.created_at))
    FROM policies p LEFT JOIN research_proposals rp ON rp.id = p.source_proposal_id AND rp.deleted_at IS NULL
    WHERE p.deleted_at IS NULL ${policyVisibility}
      AND NOT EXISTS (SELECT 1 FROM research_policy_utilizations u
        WHERE u.policy_id = p.id AND u.proposal_id = rp.id AND u.deleted_at IS NULL)`, 'rp.instructor_id', { coAuthors: true, institutional: true });

  const filters = ['1 = 1'];
  const filterParams = [];
  const addFilter = (clause, ...values) => {
    filters.push(clause);
    filterParams.push(...values);
  };
  if (typeof query.search === 'string' && query.search.trim()) {
    const term = `%${query.search.trim()}%`;
    addFilter("(o.title LIKE ? OR CONCAT_WS(' ', f.first_name, f.last_name) LIKE ?)", term, term);
  }
  if (typeof query.year === 'string' && /^\d{4}$/.test(query.year)) addFilter('YEAR(o.output_date) = ?', Number(query.year));
  if (typeof query.quarter === 'string' && /^[1-4]$/.test(query.quarter)) addFilter('QUARTER(o.output_date) = ?', Number(query.quarter));
  if (typeof query.date_from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.date_from)) addFilter('o.output_date >= ?', query.date_from);
  if (typeof query.date_to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.date_to)) addFilter('o.output_date <= ?', query.date_to);

  const track = TRACKS.includes(query.track) ? query.track : undefined;
  const pagination = parsePagination(query);
  const { counts, data } = await outputs.list(sources, sourceParams, filters, filterParams, track, pagination);
  return { counts: Object.fromEntries(TRACKS.map(key => [key, counts[key] || 0])), data, meta: buildMeta(counts[track] || 0, pagination) };
}

module.exports = { list };
