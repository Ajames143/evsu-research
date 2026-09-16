const { periodWindow, evaluate, applyExemption } = require('../domain/compliance');

const row = (over = {}) => ({
  min_proposals: 0, min_publications: 0, min_completed_papers: 0,
  actual_proposals: 0, actual_publications: 0, actual_completed: 0,
  ...over,
});

describe('compliance period', () => {
  it('treats a cycle year as open until 31 December', () => {
    expect(periodWindow({ year: 2026 }, '2026-09-17')).toEqual({ starts_on: '2026-01-01', ends_on: '2026-12-31', open: true });
    expect(periodWindow({ year: 2025 }, '2026-09-17').open).toBe(false);
  });

  it('closes a date range once its end has passed, and leaves open-ended ranges open', () => {
    expect(periodWindow({ from: '2026-01-01', to: '2026-06-30' }, '2026-09-17').open).toBe(false);
    expect(periodWindow({ from: '2026-08-01', to: null }, '2026-09-17').open).toBe(true);
    expect(periodWindow({ year: null }, '2026-09-17')).toEqual({ starts_on: null, ends_on: null, open: true });
  });
});

describe('compliance status', () => {
  it('reads exceeded, compliant and no requirement', () => {
    expect(evaluate(row({ min_publications: 1, actual_publications: 2 }), { open: false }).status).toBe('exceeded');
    expect(evaluate(row({ min_publications: 1, actual_publications: 1 }), { open: false }).status).toBe('compliant');
    expect(evaluate(row(), { open: false }).status).toBe('no_requirement');
  });

  it('flags a shortfall as at risk while the period is open', () => {
    const r = evaluate(row({ min_completed_papers: 1, actual_proposals: 2 }), { open: true });
    expect(r.status).toBe('at_risk');
    expect(r.requirements).toEqual([{ key: 'completed_papers', target: 1, actual: 0, status: 'at_risk' }]);
  });

  it('splits a closed-period shortfall into partial and non-compliance', () => {
    const partial = evaluate(row({ min_publications: 1, min_completed_papers: 1, actual_publications: 1 }), { open: false });
    expect(partial.status).toBe('partially_compliant');
    expect(partial.compliance_percent).toBe(50);
    expect(evaluate(row({ min_publications: 2, actual_publications: 1 }), { open: false }).status).toBe('partially_compliant');
    expect(evaluate(row({ min_publications: 1 }), { open: false }).status).toBe('non_compliant');
  });

  it('caps each requirement at 100% in the compliance percentage', () => {
    // The chat's example: 1/1, 2/1, 0/1.
    const r = evaluate(row({ min_proposals: 1, min_publications: 1, min_completed_papers: 1, actual_proposals: 1, actual_publications: 2 }), { open: true });
    expect(r.compliance_percent).toBe(67);
  });
});

describe('exemptions', () => {
  it('fully exempts when no threshold is overridden', () => {
    const r = evaluate(row({ min_publications: 1 }), { open: false, exemption: { id: 3, reason: 'Study leave', min_proposals: null, min_publications: null, min_completed_papers: null } });
    expect(r.status).toBe('exempt');
    expect(r.compliance_percent).toBeNull();
    expect(r.exemption.kind).toBe('exempt');
  });

  it('replaces only the thresholds an adjustment sets', () => {
    const { mins, exempt } = applyExemption({ min_proposals: 1, min_publications: 1, min_completed_papers: 0 }, { min_publications: 0 });
    expect(exempt).toBe(false);
    expect(mins).toEqual({ min_proposals: 1, min_publications: 0, min_completed_papers: 0 });

    const r = evaluate(row({ min_proposals: 1, min_publications: 1, actual_proposals: 1 }), { open: false, exemption: { id: 4, reason: 'Admin load', min_publications: 0 } });
    expect(r.status).toBe('compliant');
    expect(r.exemption.kind).toBe('adjusted');
  });
});
