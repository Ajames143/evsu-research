/**
 * Decision support: findings that call for a management response, each with a
 * suggested action. The rules read institutional data by college and flag the
 * ones below a benchmark. Benchmarks are constants; each rule also needs a
 * minimum number of records so one or two studies never trigger an alarm.
 */

const BENCHMARKS = Object.freeze({
  /** Share of completed studies that reached verified publication. */
  publicationConversion: { below: 40, minRecords: 3 },
  /** Share of approved/ongoing projects past their end date. */
  overdueShare: { above: 30, minRecords: 3 },
  /** Share of faculty with research filed in the last two years. */
  participation: { below: 50, minRecords: 5 },
  /** Share of tech-transfer candidates that have a transfer case. */
  techTransferReferral: { below: 50, minRecords: 2 },
  /** An agenda area with at most this many proposals is under-served. */
  agendaLowActivity: { atMost: 1 },
});

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

/**
 * Turns per-college figures into findings.
 * @param {object} data — { publication, delays, participation, techTransfer, agenda, urdea, funding }
 * @returns {Array<{ key, severity, area, title, finding, action, metric }>}
 */
function buildInsights({ publication, delays, participation, techTransfer, agenda, urdea = [], funding }) {
  const insights = [];

  for (const r of publication) {
    const rate = pct(r.published, r.completed);
    const b = BENCHMARKS.publicationConversion;
    if (r.completed >= b.minRecords && rate < b.below) {
      insights.push({
        key: `publication:${r.college}`, severity: rate < b.below / 2 ? 'high' : 'medium', area: r.college,
        title: 'Large backlog of unpublished completed studies',
        finding: `${r.published} of ${r.completed} completed studies are published (${rate}%).`,
        action: 'Scientific writing and journal publication capacity building',
        metric: { name: 'publication_conversion', value: rate, benchmark: b.below },
      });
    }
  }

  for (const r of delays) {
    const share = pct(r.overdue, r.active);
    const b = BENCHMARKS.overdueShare;
    if (r.active >= b.minRecords && share > b.above) {
      insights.push({
        key: `delay:${r.college}`, severity: share >= 50 ? 'high' : 'medium', area: r.college,
        title: 'Many active projects are past their end date',
        finding: `${r.overdue} of ${r.active} approved or ongoing projects are overdue (${share}%).`,
        action: 'Investigate causes of delay and provide implementation support',
        metric: { name: 'overdue_share', value: share, benchmark: b.above },
      });
    }
  }

  for (const r of participation) {
    const rate = pct(r.active, r.faculty);
    const b = BENCHMARKS.participation;
    if (r.faculty >= b.minRecords && rate < b.below) {
      insights.push({
        key: `participation:${r.college}`, severity: rate < b.below / 2 ? 'high' : 'medium', area: r.college,
        title: 'Low faculty research participation',
        finding: `${r.active} of ${r.faculty} faculty filed research in the last two years (${rate}%).`,
        action: 'Research mentoring and proposal-writing capacity building',
        metric: { name: 'participation', value: rate, benchmark: b.below },
      });
    }
  }

  for (const r of techTransfer) {
    const rate = pct(r.referred, r.candidates);
    const b = BENCHMARKS.techTransferReferral;
    if (r.candidates >= b.minRecords && rate < b.below) {
      insights.push({
        key: `tech_transfer:${r.college}`, severity: 'medium', area: r.college,
        title: 'Transferable research not yet referred',
        finding: `${r.candidates - r.referred} of ${r.candidates} research outputs rated for tech transfer have no transfer case.`,
        action: 'Technology-readiness assessment and IP referral',
        metric: { name: 'tech_transfer_referral', value: rate, benchmark: b.below },
      });
    }
  }

  const lowAgenda = agenda.filter(a => a.proposals <= BENCHMARKS.agendaLowActivity.atMost);
  if (lowAgenda.length && agenda.length) {
    insights.push({
      key: 'agenda:low', severity: lowAgenda.length > agenda.length / 2 ? 'high' : 'medium', area: 'University',
      title: 'Research agenda areas with little activity',
      finding: `${lowAgenda.length} of ${agenda.length} priority agenda areas have ${BENCHMARKS.agendaLowActivity.atMost} proposal or fewer: ${lowAgenda.map(a => a.label).join('; ')}.`,
      action: 'Targeted calls for proposals in under-served agenda areas',
      metric: { name: 'low_activity_agenda', value: lowAgenda.length, benchmark: BENCHMARKS.agendaLowActivity.atMost },
    });
  }

  const lowUrdea = urdea.filter(a => a.proposals <= BENCHMARKS.agendaLowActivity.atMost);
  if (lowUrdea.length && urdea.length) {
    insights.push({
      key: 'urdea:low', severity: lowUrdea.length > urdea.length / 2 ? 'high' : 'medium', area: 'University',
      title: 'URDEA agendas with little research',
      finding: `${lowUrdea.length} of ${urdea.length} URDEA agendas have ${BENCHMARKS.agendaLowActivity.atMost} research record or fewer: ${lowUrdea.map(a => a.label).join('; ')}.`,
      action: 'Encourage proposals and papers under the least-covered URDEA agendas',
      metric: { name: 'low_activity_urdea', value: lowUrdea.length, benchmark: BENCHMARKS.agendaLowActivity.atMost },
    });
  }

  if (funding.potential > 0 && funding.unfunded > 0) {
    insights.push({
      key: 'funding:potential', severity: 'medium', area: 'University',
      title: 'Research with external funding potential is not externally funded',
      finding: `${funding.unfunded} of ${funding.potential} research records rated for external funding have no external funding on record.`,
      action: 'Prioritize external grant proposal development for these studies',
      metric: { name: 'unfunded_potential', value: funding.unfunded, benchmark: 0 },
    });
  }

  const order = { high: 0, medium: 1 };
  return insights.sort((a, b) => order[a.severity] - order[b.severity] || a.title.localeCompare(b.title));
}

module.exports = { BENCHMARKS, pct, buildInsights };
