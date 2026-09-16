const { buildInsights, pct } = require('../domain/decisionSupport');

const empty = { publication: [], delays: [], participation: [], techTransfer: [], agenda: [], funding: { potential: 0, unfunded: 0 } };

describe('decision support rules', () => {
  it('flags a college with a low publication conversion, high when under half the benchmark', () => {
    const insights = buildInsights({ ...empty, publication: [
      { college: 'Engineering', completed: 10, published: 1 },
      { college: 'Education', completed: 10, published: 3 },
      { college: 'Nursing', completed: 10, published: 8 },
    ] });
    expect(insights.map(i => [i.area, i.severity])).toEqual([['Engineering', 'high'], ['Education', 'medium']]);
    expect(insights[0].action).toMatch(/publication capacity building/i);
  });

  it('needs enough records before raising an alarm', () => {
    const insights = buildInsights({ ...empty,
      publication: [{ college: 'Engineering', completed: 2, published: 0 }],
      delays: [{ college: 'Engineering', active: 2, overdue: 2 }],
      participation: [{ college: 'Engineering', faculty: 4, active: 0 }],
    });
    expect(insights).toEqual([]);
  });

  it('flags overdue projects, low participation and unreferred tech transfer', () => {
    const insights = buildInsights({ ...empty,
      delays: [{ college: 'A', active: 10, overdue: 6 }],
      participation: [{ college: 'B', faculty: 20, active: 4 }],
      techTransfer: [{ college: 'C', candidates: 4, referred: 1 }],
    });
    expect(insights.map(i => i.key).sort()).toEqual(['delay:A', 'participation:B', 'tech_transfer:C']);
  });

  it('flags under-served agenda areas and unfunded potential university-wide', () => {
    const insights = buildInsights({ ...empty,
      agenda: [{ label: 'Food Security', proposals: 0 }, { label: 'Health', proposals: 5 }],
      funding: { potential: 6, unfunded: 4 },
    });
    expect(insights.find(i => i.key === 'agenda:low').finding).toContain('Food Security');
    expect(insights.find(i => i.key === 'funding:potential').finding).toContain('4 of 6');
  });

  it('flags URDEA agendas with little research', () => {
    const insights = buildInsights({ ...empty,
      urdea: [{ label: 'Waray Culture and the Arts', proposals: 0 }, { label: 'Quality Education', proposals: 1 }, { label: 'Climate Action', proposals: 4 }],
    });
    const urdea = insights.find(i => i.key === 'urdea:low');
    expect(urdea.finding).toContain('2 of 3 URDEA agendas');
    expect(urdea.severity).toBe('high');
  });

  it('computes rates safely', () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(0, 0)).toBeNull();
  });
});
