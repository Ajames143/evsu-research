const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const {
  buildPlaceholderValues,
  resolveKey,
  ordinal,
} = require('../domain/certificateTemplate');
const { fillDocx, appendNotice, DocxTemplateError } = require('../infrastructure/docxTemplate');

/** A detailed Published certificate row as certificateRepository.findDetailedById returns one. */
const CERT = {
  id: 7,
  certificate_id: 'RMEO-CERT-2025-9B4F2',
  certificate_type: 'published',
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
  department_name: 'Department of Civil Engineering',
  department_college: 'College of Engineering',
  linked_co_authors: 'Jose Rizal',
  linked_co_author_departments: 'Department of History, College of Arts and Sciences',
  external_co_authors: 'A. Bonifacio',
  purpose: 'ipcr',
  approved_at: '2026-09-11T02:30:00.000Z',
  created_at: '2026-09-01T00:00:00.000Z',
  director_name: 'Roseanna H. Refuerzo, Ph.D.',
  director_title: 'Director, RMEO',
  head_of_research_name: 'James Pedrera, M.Sc.',
  head_of_research_title: 'Head of Research',
  pickup_location: 'RMEO, Admin Bldg.',
};

/** A minimal .docx: one paragraph per entry, each paragraph a list of runs. */
function makeDocx(paragraphs) {
  const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const body = paragraphs
    .map(runs => `<w:p>${[].concat(runs).map(r => `<w:r><w:t xml:space="preserve">${escape(r)}</w:t></w:r>`).join('')}</w:p>`)
    .join('');
  const zip = new PizZip();
  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '</Types>');
  zip.file('_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '</Relationships>');
  zip.file('word/document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
  return zip.generate({ type: 'nodebuffer' });
}

/** The body text of a filled .docx, read without treating anything as a placeholder. */
function textOf(buffer) {
  return new Docxtemplater(new PizZip(buffer), { delimiters: { start: '<%%', end: '%%>' } }).getFullText();
}

function fill(paragraphs, cert = CERT) {
  return fillDocx(makeDocx(paragraphs), { resolveKey, values: buildPlaceholderValues(cert) });
}

describe('Certificate template placeholders', () => {
  describe('resolveKey', () => {
    it('reads the blanks exactly as the EVSU Published form writes them', () => {
      expect(resolveKey('Name')).toBe('author_name');
      expect(resolveKey('Academic Rank')).toBe('faculty_rank');
      expect(resolveKey('Department, College')).toBe('department_college');
      expect(resolveKey('Full Citation')).toBe('full_citation');
      expect(resolveKey('Month and Year')).toBe('month_and_year');
    });

    it('drops an example hint written inside the blank', () => {
      expect(resolveKey('Purpose (e.g., Individual Performance Commitment and Review (IPCR)')).toBe('purpose');
    });

    it('reads a blank made only of indexing examples as the indexing field', () => {
      expect(resolveKey('(e.g., Scopus, ACI, Web of Science, Refereed Journal)')).toBe('indexing');
    });

    it('ignores case, underscores and spacing, so old {{snake_case}} keys still resolve', () => {
      expect(resolveKey(' CERTIFICATE_ID ')).toBe('certificate_id');
      expect(resolveKey('faculty_name')).toBe('author_name');
      expect(resolveKey('department ,college')).toBe('department_college');
    });

    it('names nothing for an unknown placeholder', () => {
      expect(resolveKey('Favourite Colour')).toBeNull();
    });
  });

  describe('buildPlaceholderValues', () => {
    const values = buildPlaceholderValues(CERT);

    it('builds the author name with a middle initial', () => {
      expect(values.author_name).toBe('Maria S. Dela Cruz');
    });

    it('joins department and college', () => {
      expect(values.department_college).toBe('Department of Civil Engineering, College of Engineering');
    });

    it('lists linked and external co-authors apart from the certificate holder', () => {
      expect(values.co_authors).toBe('Jose Rizal, A. Bonifacio');
      expect(values.all_authors).toBe('Maria S. Dela Cruz, Jose Rizal, A. Bonifacio');
    });

    it('writes an APA citation with the holder in surname-initials form, without a closing period', () => {
      expect(values.full_citation).toBe(
        'Dela Cruz, M. S., Jose Rizal, & A. Bonifacio (2025). Machine Learning for Coastal Resource Management. Philippine Journal of Science, 152(3)'
      );
    });

    it('spells out every index the paper carries', () => {
      expect(values.indexing).toBe('Scopus, ACI');
    });

    it('labels the purpose in full rather than by its code', () => {
      expect(values.purpose).toBe('Individual Performance Commitment and Review (IPCR)');
    });

    it('dates the certificate from its approval, not from today', () => {
      expect(values.day).toBe('11th');
      expect(values.month_and_year).toBe('September 2026');
    });

    it('describes a completed research project', () => {
      const v = buildPlaceholderValues({
        ...CERT,
        certificate_type: 'completed',
        publication_title: null,
        proposal_title: 'Seaweed Farming Yields in Leyte Gulf',
        proposal_completed_at: '2026-03-30T00:00:00.000Z',
        proposal_co_authors: 'Ana Reyes',
      });
      expect(v.title).toBe('Seaweed Farming Yields in Leyte Gulf');
      expect(v.status).toBe('completed');
      expect(v.year).toBe('2026');
      expect(v.co_authors).toBe('Ana Reyes');
      expect(v.full_citation).toBe('');
      expect(v.indexing).toBe('');
    });

    it('describes an IP product by its stage', () => {
      const v = buildPlaceholderValues({
        ...CERT,
        certificate_type: 'ip_products',
        tech_transfer_title: 'Solar Fish Dryer',
        ip_stage: 'ip_granted',
        ip_type: 'utility_model',
        ip_grant_date: '2024-05-02',
      });
      expect(v.status).toBe('granted');
      expect(v.ip_type).toBe('Utility Model');
      expect(v.year).toBe('2024');
    });

    it('fills every key even for an empty row, so no field prints as a raw placeholder', () => {
      const v = buildPlaceholderValues({ certificate_type: 'cw' });
      expect(Object.values(v).every(x => typeof x === 'string')).toBe(true);
    });
  });

  describe('ordinal', () => {
    it.each([[1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'], [11, '11th'], [12, '12th'], [13, '13th'], [22, '22nd']])(
      '%i → %s', (n, expected) => expect(ordinal(n)).toBe(expected)
    );
  });
});

describe('fillDocx', () => {
  it('fills bracket placeholders', () => {
    const { buffer } = fill(['This is to certify that [Name], [Academic Rank], has a [Status] paper.']);
    expect(textOf(buffer)).toBe('This is to certify that Maria S. Dela Cruz, Associate Professor II, has a published paper.');
  });

  it('fills a placeholder Word split across formatting runs', () => {
    const { buffer } = fill([['entitled: [Ti', 'tle', ']']]);
    expect(textOf(buffer)).toBe('entitled: Machine Learning for Coastal Resource Management');
  });

  it('still fills {{snake_case}} placeholders from older templates', () => {
    const { buffer } = fill(['ID {{certificate_id}} for {{ FACULTY_NAME }}']);
    expect(textOf(buffer)).toBe('ID RMEO-CERT-2025-9B4F2 for Maria S. Dela Cruz');
  });

  it('leaves an unknown placeholder visible and reports it', () => {
    const { buffer, unknown } = fill(['Colour: [Favourite Colour]']);
    expect(textOf(buffer)).toBe('Colour: [Favourite Colour]');
    expect(unknown).toEqual(['Favourite Colour']);
  });

  it('does not read a bracket inside a value as another placeholder', () => {
    const { buffer } = fill(['[Title]'], { ...CERT, publication_title: 'Mapping [Name] Conventions' });
    expect(textOf(buffer)).toBe('Mapping [Name] Conventions');
  });

  it('escapes a value that contains XML', () => {
    const { buffer } = fill(['[Title]'], { ...CERT, publication_title: 'A <b>bold</b> & brave title' });
    expect(textOf(buffer)).toBe('A <b>bold</b> & brave title');
  });

  it('tolerates the stray bracket the Published form ships with', () => {
    const { buffer, text } = fill(['of the [Department, College]] has']);
    expect(textOf(buffer)).toBe('of the Department of Civil Engineering, College of Engineering] has');
    expect(text.split('[').length).not.toBe(text.split(']').length);
  });

  it('counts how often each placeholder is used', () => {
    const { usage } = fill(['[Name] and [Name] of [Department, College]']);
    expect(usage.author_name).toBe(2);
    expect(usage.department_college).toBe(1);
  });

  it('rejects a file that is not a Word document', () => {
    expect(() => fillDocx(Buffer.from('not a zip'), { resolveKey, values: {} }))
      .toThrow(DocxTemplateError);
  });
});

describe('appendNotice', () => {
  const NOTICE = { left: 'This is a Computer Generated', right: 'Certificate ID: RMEO-CERT-2026-9B4F2' };

  /** The document XML of a .docx, as text. */
  const xmlOf = (buffer) => new PizZip(buffer).file('word/document.xml').asText();

  it('prints the notice on the left and the certificate ID on the right, after the form', () => {
    const { buffer } = fill(['Certified: [Name]']);
    const text = textOf(appendNotice(buffer, NOTICE));

    expect(text.indexOf('Certified: ')).toBeLessThan(text.indexOf(NOTICE.left));
    expect(text.indexOf(NOTICE.left)).toBeLessThan(text.indexOf('RMEO-CERT-2026-9B4F2'));
    expect(text).not.toContain('unique ID');
  });

  it('puts both halves on one line, split by a right tab stop at the text width', () => {
    const withSection = new PizZip(makeDocx(['Form']));
    const xml = withSection.file('word/document.xml').asText().replace('</w:body>',
      '<w:sectPr><w:pgSz w:w="16838" w:h="11906"/><w:pgMar w:top="720" w:right="1000" w:left="1440"/></w:sectPr></w:body>');
    withSection.file('word/document.xml', xml);

    const out = xmlOf(appendNotice(withSection.generate({ type: 'nodebuffer' }), NOTICE));
    const notice = out.slice(out.lastIndexOf('<w:p>'), out.lastIndexOf('</w:p>'));

    expect(notice).toContain('<w:tab w:val="right" w:pos="14398"/>');
    expect(notice).toContain(NOTICE.left);
    expect(notice).toContain(NOTICE.right);
    expect(notice).not.toContain('<w:br/>');
  });

  it('keeps the section properties as the last thing in the body', () => {
    // Word requires the body-level <w:sectPr> to close the body; a notice
    // written after it would make the document invalid.
    const withSection = new PizZip(makeDocx(['Form']));
    const xml = withSection.file('word/document.xml').asText()
      .replace('</w:body>', '<w:sectPr><w:pgSz w:w="16838" w:h="11906"/></w:sectPr></w:body>');
    withSection.file('word/document.xml', xml);

    const out = xmlOf(appendNotice(withSection.generate({ type: 'nodebuffer' }), NOTICE));

    expect(out.indexOf(NOTICE.left)).toBeLessThan(out.lastIndexOf('<w:sectPr'));
    expect(out).toMatch(/<\/w:sectPr><\/w:body>/);
  });

  it('escapes the notice text so it cannot break the document XML', () => {
    const out = appendNotice(makeDocx(['Form']), { left: 'R&D <Office>', right: 'ID' });
    expect(xmlOf(out)).toContain('R&amp;D &lt;Office&gt;');
    expect(textOf(out)).toContain('R&D <Office>');
  });
});
