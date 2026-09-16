const repo = require('../repositories/decisionSupportRepository');
const OpportunityService = require('./opportunityService');
const { orgScopeSql } = require('../utils/scope');
const { BENCHMARKS, pct, buildInsights } = require('../domain/decisionSupport');

const num = (v) => Number(v || 0);
const sum = (rows, key) => rows.reduce((total, r) => total + num(r[key]), 0);
const numbers = (rows, keys) => rows.map(r => ({ ...r, ...Object.fromEntries(keys.map(k => [k, num(r[k])])) }));

const DecisionSupportService = {
  /**
   * University (or the user's campus/college) research intelligence: the key
   * rates, the same rates per college, and the findings that call for action.
   */
  async overview(user) {
    const scope = (expr) => orgScopeSql(user, expr);

    const [publicationRows, delayRows, participationRows, techRows, fundingRow, agendaRows, urdeaRows, opportunities] = await Promise.all([
      repo.publicationConversion(scope),
      repo.delays(scope),
      repo.participation(scope),
      repo.techTransfer(scope),
      repo.fundingPotential(scope),
      repo.agendaCoverage(scope),
      repo.urdeaCoverage(scope),
      OpportunityService.summary(user),
    ]);

    const publication = numbers(publicationRows, ['completed', 'published']);
    const delays = numbers(delayRows, ['active', 'overdue']);
    const participation = numbers(participationRows, ['faculty', 'active']);
    const techTransfer = numbers(techRows, ['candidates', 'referred']);
    const agenda = numbers(agendaRows, ['proposals']);
    const urdea = numbers(urdeaRows, ['proposals']);
    const funding = { potential: num(fundingRow?.potential), unfunded: num(fundingRow?.unfunded) };

    // One row per college, with each rate beside its counts.
    const colleges = new Map();
    const at = (college) => {
      if (!colleges.has(college)) colleges.set(college, { college });
      return colleges.get(college);
    };
    for (const r of publication) Object.assign(at(r.college), { completed: r.completed, published: r.published, publication_conversion: pct(r.published, r.completed) });
    for (const r of delays) Object.assign(at(r.college), { active: r.active, overdue: r.overdue, overdue_share: pct(r.overdue, r.active) });
    for (const r of participation) Object.assign(at(r.college), { faculty: r.faculty, active_faculty: r.active, participation: pct(r.active, r.faculty) });
    for (const r of techTransfer) Object.assign(at(r.college), { tt_candidates: r.candidates, tt_referred: r.referred });

    return {
      kpis: {
        publication_conversion: pct(sum(publication, 'published'), sum(publication, 'completed')),
        completed_studies: sum(publication, 'completed'),
        overdue_share: pct(sum(delays, 'overdue'), sum(delays, 'active')),
        active_projects: sum(delays, 'active'),
        participation: pct(sum(participation, 'active'), sum(participation, 'faculty')),
        tech_transfer_referral: pct(sum(techTransfer, 'referred'), sum(techTransfer, 'candidates')),
        unfunded_potential: funding.unfunded,
      },
      benchmarks: BENCHMARKS,
      insights: buildInsights({ publication, delays, participation, techTransfer, agenda, urdea, funding }),
      by_college: [...colleges.values()].sort((a, b) => a.college.localeCompare(b.college)),
      agenda,
      urdea,
      opportunities,
    };
  },
};

module.exports = DecisionSupportService;
