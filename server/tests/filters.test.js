const { buildFilters, toWhere, escapeLike, filterKeys, MAX_VALUES } = require('../core/filters');
const { PROPOSAL_FILTERS } = require('../domain/proposalFilters');

const SPEC = {
  search:   { type: 'text', columns: ['t.title', 't.code'] },
  stage:    { type: 'enum', column: 't.stage', values: ['draft', 'approved'], aliases: { pending: 'draft' } },
  campus:   { type: 'string', column: 't.campus' },
  quarter:  { type: 'int', column: 't.quarter', min: 1, max: 4 },
  active:   { type: 'bool', column: 't.is_active' },
  tags:     { type: 'anyFlag', flags: { a: 't.flag_a', b: 't.flag_b' } },
  filed:    { type: 'dateRange', column: 't.created_at', from: 'date_from', to: 'date_to' },
  budget:   { type: 'range', column: 't.budget', min: 'budget_min', max: 'budget_max' },
  stale:    { type: 'toggle', sql: 't.days > ?', params: [30] },
  child: {
    type: 'string', matchRepeat: 2,
    match: ph => `(EXISTS (SELECT 1 FROM c WHERE c.v IN (${ph})) OR t.legacy IN (${ph}))`,
  },
};

const build = (query, opts) => buildFilters(SPEC, query, opts);

describe('buildFilters', () => {
  it('returns nothing for an empty query and ignores unknown keys', () => {
    expect(build({})).toEqual({ conditions: [], params: [] });
    expect(build({ page: '2', per_page: '10', sort: 'title; DROP TABLE x' })).toEqual({ conditions: [], params: [] });
  });

  describe('text', () => {
    it('searches every column with one escaped LIKE value each', () => {
      const { conditions, params } = build({ search: '  100%_done\\ ' });
      expect(conditions).toEqual(['(t.title LIKE ? OR t.code LIKE ?)']);
      expect(params).toEqual(['%100\\%\\_done\\\\%', '%100\\%\\_done\\\\%']);
    });

    it('keeps an injection attempt as a parameter, never as SQL', () => {
      const payload = "' OR 1=1 --";
      const { conditions, params } = build({ search: payload });
      expect(conditions.join(' ')).not.toContain('1=1');
      expect(params[0]).toBe(`%${payload}%`);
    });

    it('treats a blank search as no filter', () => {
      expect(build({ search: '   ' }).conditions).toEqual([]);
    });
  });

  describe('enum', () => {
    it('accepts one value, a comma list, or repeated params', () => {
      expect(build({ stage: 'draft' })).toEqual({ conditions: ['t.stage IN (?)'], params: ['draft'] });
      expect(build({ stage: 'draft,approved' }).params).toEqual(['draft', 'approved']);
      expect(build({ stage: ['draft', 'approved'] }).conditions).toEqual(['t.stage IN (?, ?)']);
    });

    it('resolves aliases and de-duplicates', () => {
      expect(build({ stage: 'pending,draft' }).params).toEqual(['draft']);
    });

    it('rejects a value outside the allowlist with a 400', () => {
      expect(() => build({ stage: "draft') OR ('1'='1" })).toThrow(expect.objectContaining({ status: 400 }));
      expect(() => build({ stage: 'deleted' })).toThrow(/Invalid stage: deleted/);
    });

    it(`caps a list at ${MAX_VALUES} values`, () => {
      const many = Array.from({ length: MAX_VALUES + 1 }, (_, i) => `c${i}`);
      expect(() => build({ campus: many })).toThrow(expect.objectContaining({ status: 400 }));
      expect(() => build({ stage: many.join(',') })).toThrow(expect.objectContaining({ status: 400 }));
    });
  });

  it('string passes free values through as parameters', () => {
    expect(build({ campus: ['Tanauan', "Main'; --"] }))
      .toEqual({ conditions: ['t.campus IN (?, ?)'], params: ['Tanauan', "Main'; --"] });
  });

  it('string never splits a value on its commas', () => {
    expect(build({ campus: 'Industry, Innovation and Infrastructure' }).params)
      .toEqual(['Industry, Innovation and Infrastructure']);
    expect(build({ campus: ['Zero Hunger', 'Science, Technology'] }).params)
      .toEqual(['Zero Hunger', 'Science, Technology']);
  });

  it('a custom match repeats its value list as often as the SQL consumes it', () => {
    const { conditions, params } = build({ child: ['x', 'y'] });
    expect(conditions[0]).toBe('(EXISTS (SELECT 1 FROM c WHERE c.v IN (?, ?)) OR t.legacy IN (?, ?))');
    expect(params).toEqual(['x', 'y', 'x', 'y']);
  });

  describe('int', () => {
    it('parses whole numbers within bounds', () => {
      expect(build({ quarter: '1,4' })).toEqual({ conditions: ['t.quarter IN (?, ?)'], params: [1, 4] });
    });

    it.each(['0', '5', '2.5', '1abc', '1 OR 1=1'])('rejects %p', (value) => {
      expect(() => build({ quarter: value })).toThrow(expect.objectContaining({ status: 400 }));
    });
  });

  describe('bool', () => {
    it('is tri-state: absent means any', () => {
      expect(build({ active: 'true' }).conditions).toEqual(['t.is_active = 1']);
      expect(build({ active: '0' }).conditions).toEqual(['COALESCE(t.is_active, 0) = 0']);
      expect(build({ active: '' }).conditions).toEqual([]);
    });

    it('rejects anything else', () => {
      expect(() => build({ active: 'maybe' })).toThrow(expect.objectContaining({ status: 400 }));
    });
  });

  it('anyFlag ORs only known flag columns', () => {
    expect(build({ tags: 'a,b' }).conditions).toEqual(['(t.flag_a = 1 OR t.flag_b = 1)']);
    expect(() => build({ tags: 'a,t.password' })).toThrow(expect.objectContaining({ status: 400 }));
  });

  describe('dateRange', () => {
    it('includes the whole of the end day', () => {
      expect(build({ date_from: '2026-01-01', date_to: '2026-01-31' })).toEqual({
        conditions: ['t.created_at >= ? AND t.created_at < DATE_ADD(?, INTERVAL 1 DAY)'],
        params: ['2026-01-01', '2026-01-31'],
      });
    });

    it('accepts a single bound', () => {
      expect(build({ date_to: '2026-01-31' }).params).toEqual(['2026-01-31']);
    });

    it('rejects malformed dates and an inverted range', () => {
      expect(() => build({ date_from: '01/02/2026' })).toThrow(/date_from must be a date/);
      expect(() => build({ date_from: '2026-02-01', date_to: '2026-01-01' })).toThrow(/must not be after/);
    });
  });

  describe('range', () => {
    it('applies inclusive numeric bounds', () => {
      expect(build({ budget_min: '100000', budget_max: '500000' })).toEqual({
        conditions: ['t.budget >= ? AND t.budget <= ?'],
        params: [100000, 500000],
      });
    });

    it('rejects non-numbers and an inverted range', () => {
      expect(() => build({ budget_min: 'lots' })).toThrow(expect.objectContaining({ status: 400 }));
      expect(() => build({ budget_min: '9', budget_max: '1' })).toThrow(/must not exceed/);
    });
  });

  it('toggle applies its fixed condition only when true', () => {
    expect(build({ stale: 'true' })).toEqual({ conditions: ['t.days > ?'], params: [30] });
    expect(build({ stale: 'false' }).conditions).toEqual([]);
    expect(() => build({ stale: 'yes' })).toThrow(expect.objectContaining({ status: 400 }));
  });

  it('combines fields with AND, keeping params in condition order', () => {
    const { conditions, params } = build({ campus: 'Main', stage: 'draft', quarter: '2' });
    expect(toWhere(conditions)).toBe('WHERE t.stage IN (?) AND t.campus IN (?) AND t.quarter IN (?)');
    expect(params).toEqual(['draft', 'Main', 2]);
  });

  it('omits the requested keys (facet counts exclude their own field)', () => {
    expect(build({ stage: 'draft', campus: 'Main' }, { omit: ['stage'] }).params).toEqual(['Main']);
  });

  it('toWhere is empty when there is nothing to filter on', () => {
    expect(toWhere([])).toBe('');
  });

  it('filterKeys lists the query parameters a spec reads', () => {
    expect(filterKeys(SPEC)).toEqual(expect.arrayContaining(['search', 'date_from', 'date_to', 'budget_min', 'budget_max']));
    expect(filterKeys(SPEC)).not.toContain('filed');
  });

  it('escapeLike escapes only the LIKE wildcards and the escape character', () => {
    expect(escapeLike('a%b_c\\d')).toBe('a\\%b\\_c\\\\d');
  });
});

describe('PROPOSAL_FILTERS', () => {
  it('builds every field without throwing on valid input', () => {
    const { conditions, params } = buildFilters(PROPOSAL_FILTERS, {
      search: 'rice', stage: 'ongoing,completed', status: 'pending_review', submission_type: 'proposal',
      cycle_year: '2026', quarter: '3', year: '2026', campus: 'Tanauan', college: 'School of Engineering',
      department: 'Civil Engineering', cluster: 'Agriculture', priority_agenda: 'Food Security',
      socioeconomic_objective: 'Health', type_of_research: 'Applied Research',
      sdg: ['Zero Hunger', 'Industry, Innovation and Infrastructure'], category: '1', funding_source: 'institution', tags: 'funding_eligible',
      is_ongoing_study: 'true', is_published_study: 'false', date_from: '2026-01-01', date_to: '2026-12-31',
      budget_min: '100000', stale: 'true',
    });
    const placeholders = conditions.join(' ').match(/\?/g).length;
    expect(placeholders).toBe(params.length);
    expect(params).toContain('submitted'); // pending_review alias
  });

  it('matches campus and college on the presenter first, the profile second', () => {
    const { conditions } = buildFilters(PROPOSAL_FILTERS, { campus: 'Main', college: 'X' });
    expect(conditions[0]).toContain('rp.presenter_campus');
    expect(conditions[0]).toContain('f.campus');
    expect(conditions[1]).toContain('rp.presenter_college');
    expect(conditions[1]).toContain('d.college');
  });

  describe('track filter', () => {
    it('searches linked presentation titles alongside submission fields for the presentation track', () => {
      const { conditions, params } = buildFilters(PROPOSAL_FILTERS, { track: 'presentation', search: 'bridg%' });
      expect(conditions[0]).toContain('rp.title LIKE ?');
      expect(conditions[0]).toContain('dr.proposal_id = rp.id');
      expect(conditions[0]).toContain('dr.deleted_at IS NULL');
      expect(conditions[0]).toContain('dr.title LIKE ?');
      expect(params).toEqual(Array(5).fill('%bridg\\%%'));
      expect(buildFilters(PROPOSAL_FILTERS, { search: 'bridg' }).conditions[0]).not.toContain('dissemination_records');
    });

    it('returns no condition when track is all or empty', () => {
      expect(buildFilters(PROPOSAL_FILTERS, { track: 'all' }).conditions).toEqual([]);
      expect(buildFilters(PROPOSAL_FILTERS, { track: '' }).conditions).toEqual([]);
    });

    it('builds conditions for every research pathway', () => {
      const tt = buildFilters(PROPOSAL_FILTERS, { track: 'tech_transfer' });
      expect(tt.conditions[0]).toContain('tech_transfers');
      expect(tt.conditions[0]).not.toContain('tech_transfer_potential');

      const ongoing = buildFilters(PROPOSAL_FILTERS, { track: 'ongoing' });
      expect(ongoing.conditions[0]).toContain('rp.stage = "ongoing"');
      expect(ongoing.conditions[0]).not.toContain('approved');
      expect(ongoing.conditions[0]).toContain('rp.is_ongoing_study');

      const policy = buildFilters(PROPOSAL_FILTERS, { track: 'policy' });
      expect(policy.conditions[0]).toContain('research_policy_utilizations');
      expect(policy.conditions[0]).toContain('policies');

      const comm = buildFilters(PROPOSAL_FILTERS, { track: 'commercialization' });
      expect(comm.conditions[0]).toContain('commercialization_records');

      const pub = buildFilters(PROPOSAL_FILTERS, { track: 'publication' });
      expect(pub.conditions[0]).toContain('publications');

      const funding = buildFilters(PROPOSAL_FILTERS, { track: 'funding' });
      expect(funding.conditions[0]).toContain('funding_eligible');

      const presentation = buildFilters(PROPOSAL_FILTERS, { track: 'presentation' });
      expect(presentation.conditions[0]).toContain('dissemination_records');
      expect(presentation.conditions[0]).toContain('conference_presentation');
    });

    it('rejects an invalid track with a 400', () => {
      expect(() => buildFilters(PROPOSAL_FILTERS, { track: 'invalid_track' })).toThrow(/Invalid track: invalid_track/);
    });
  });
});
