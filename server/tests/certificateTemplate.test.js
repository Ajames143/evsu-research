const {
  buildPlaceholderValues,
  renderTemplateHtml,
  unknownPlaceholders,
  healSplitPlaceholders,
  stripActiveContent,
} = require('../domain/certificateTemplate');

/** A detailed certificate row as certificateRepository.findDetailedById returns one. */
const CERT = {
  id: 7,
  certificate_id: 'RMEO-CERT-2025-9B4F2',
  publication_title: 'Machine Learning for Coastal Resource Management',
  publication_type: 'journal_article',
  journal_name: 'Philippine Journal of Science',
  publisher: null,
  volume_no: '152',
  issue_no: '3',
  isbn: null,
  index_type: 'scopus,aci',
  publication_year: 2025,
  publication_date: '2025-06-15',
  faculty_first_name: 'Maria',
  faculty_middle_name: 'Santos',
  faculty_last_name: 'Dela Cruz',
  faculty_rank: 'Associate Professor II',
  faculty_campus: 'Main Campus',
  department_name: 'College of Engineering',
  linked_co_authors: 'Jose Rizal',
  external_co_authors: 'A. Bonifacio',
  purpose: 'nbc_461_promotion',
  approved_at: '2026-09-11T02:30:00.000Z',
  created_at: '2026-09-01T00:00:00.000Z',
  director_name: 'Roseanna H. Refuerzo, Ph.D.',
  director_title: 'Director, RMEO',
  head_of_research_name: 'James Pedrera, M.Sc.',
  head_of_research_title: 'Head of Research',
  pickup_location: 'RMEO, Admin Bldg.',
};

describe('Certificate template rendering', () => {
  describe('buildPlaceholderValues', () => {
    const values = buildPlaceholderValues(CERT);

    it('builds the author name with a middle initial', () => {
      expect(values.author_name).toBe('Maria S. Dela Cruz');
    });

    it('lists the author ahead of linked and external co-authors', () => {
      expect(values.all_authors).toBe('Maria S. Dela Cruz, Jose Rizal, A. Bonifacio');
    });

    it('spells out every index the paper carries', () => {
      expect(values.indexing).toBe('Scopus, ACI');
    });

    it('falls back to a neutral phrase when the paper is not indexed', () => {
      expect(buildPlaceholderValues({ ...CERT, index_type: '' }).indexing)
        .toBe('Peer-Reviewed / Institutional Index');
    });

    it('labels the purpose in full rather than by its code', () => {
      expect(values.purpose).toBe('NBC 461 / Faculty Promotion & Ranking');
    });

    it('dates the certificate from its approval, not from today', () => {
      expect(values.issue_year).toBe('2026');
      expect(values.issue_month).toBe('September');
    });

    it('leaves a field the publication does not carry empty rather than undefined', () => {
      expect(values.isbn).toBe('');
      expect(values.publisher).toBe('');
    });
  });

  describe('renderTemplateHtml', () => {
    const values = buildPlaceholderValues(CERT);

    it('substitutes a placeholder with its value', () => {
      expect(renderTemplateHtml('<p>ID: {{certificate_id}}</p>', values))
        .toBe('<p>ID: RMEO-CERT-2025-9B4F2</p>');
    });

    it('ignores placeholder case and surrounding spaces', () => {
      expect(renderTemplateHtml('<p>{{ CERTIFICATE_ID }}</p>', values))
        .toBe('<p>RMEO-CERT-2025-9B4F2</p>');
    });

    it('accepts the names the settings screen advertised before the contract settled', () => {
      expect(renderTemplateHtml('<p>{{FACULTY_NAME}} / {{HEAD_OF_RESEARCH}}</p>', values))
        .toBe('<p>Maria S. Dela Cruz / James Pedrera, M.Sc.</p>');
    });

    it('substitutes a placeholder Word split across formatting runs', () => {
      expect(renderTemplateHtml('<p>{{paper<em>_title</em>}}</p>', values))
        .toBe('<p>Machine Learning for Coastal Resource Management</p>');
    });

    it('leaves an unknown placeholder visible instead of blanking it', () => {
      expect(renderTemplateHtml('<p>{{not_a_field}}</p>', values))
        .toBe('<p>{{not_a_field}}</p>');
    });

    it('escapes a value that contains markup', () => {
      const hostile = buildPlaceholderValues({ ...CERT, publication_title: '<img src=x onerror=alert(1)>' });
      const html = renderTemplateHtml('<p>{{paper_title}}</p>', hostile);
      expect(html).not.toContain('<img');
      expect(html).toContain('&lt;img');
    });

    it('preserves the template markup around a placeholder', () => {
      expect(renderTemplateHtml('<h1>Certificate</h1><p><strong>{{author_name}}</strong></p>', values))
        .toBe('<h1>Certificate</h1><p><strong>Maria S. Dela Cruz</strong></p>');
    });

    it('renders an empty template as an empty string', () => {
      expect(renderTemplateHtml('', values)).toBe('');
      expect(renderTemplateHtml(null, values)).toBe('');
    });
  });

  describe('stripActiveContent', () => {
    it('removes a script the document smuggled in', () => {
      expect(stripActiveContent('<p>a</p><script>alert(1)</script><p>b</p>'))
        .toBe('<p>a</p><p>b</p>');
    });

    it('removes inline event handlers', () => {
      expect(stripActiveContent('<p onclick="alert(1)">a</p>')).toBe('<p>a</p>');
    });

    it('defuses a javascript: href', () => {
      expect(stripActiveContent('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript:');
    });
  });

  describe('healSplitPlaceholders', () => {
    it('drops tags inside a placeholder and nothing outside one', () => {
      expect(healSplitPlaceholders('<b>keep</b> {{a<i>_b</i>}} <b>keep</b>'))
        .toBe('<b>keep</b> {{a_b}} <b>keep</b>');
    });

    it('leaves stray braces alone', () => {
      expect(healSplitPlaceholders('<p>{{ unclosed</p>')).toBe('<p>{{ unclosed</p>');
    });
  });

  describe('unknownPlaceholders', () => {
    it('reports only the placeholders that name nothing', () => {
      const found = unknownPlaceholders('<p>{{certificate_id}} {{faculty_name}} {{typo_here}}</p>');
      expect(found).toEqual(['typo_here']);
    });

    it('reports nothing for a template that uses no placeholders', () => {
      expect(unknownPlaceholders('<p>Plain certificate</p>')).toEqual([]);
    });
  });
});
