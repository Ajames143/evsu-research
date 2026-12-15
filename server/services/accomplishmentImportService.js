const ExcelJS = require('exceljs');
const { AppError, BadRequestError } = require('../core/AppError');
const { withTransaction } = require('../data/transaction');
const { parsePublicationDate, normalizeExternalCoAuthors, normalizeIndexTypes, typeFieldValues, statusColumnFor } = require('../domain/publication');
const { PRESENTATION_TYPES } = require('../domain/dissemination');
const { safeExternalUrl } = require('../utils/url');
const repository = require('../repositories/verificationRepository');
const publications = require('../repositories/publicationRepository');
const publicationService = require('./publicationService');
const disseminationService = require('./disseminationService');
const techTransferService = require('./techTransferService');

const SHEETS = [
  { sheet: 'Journal Articles & Literary', kind: 'publication', title: 'Title', subtype: 'journal_article' },
  { sheet: 'Edited Book Chapters', kind: 'publication', title: 'Title', subtype: 'book_chapter' },
  { sheet: 'Books', kind: 'publication', title: 'Title', subtype: 'book' },
  { sheet: 'Technology Transfer', kind: 'tech_transfer', title: 'Technology / Title' },
  { sheet: 'Conference Presentations', kind: 'dissemination', title: 'Title of the Paper' },
];
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const MAX_ROWS = 1000;
const INDEX_PATTERNS = {
  scopus: /\bscopus\b/i,
  web_of_science: /\b(?:web of science|wos)\b/i,
  aci: /\b(?:asean citation index|aci)\b/i,
  peer_reviewed_journal: /\b(?:peer[\s-]+reviewed|refereed)\s+journals?\b/i,
};

const nameKey = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const orcidKey = value => value?.match(/\b\d{4}-\d{4}-\d{4}-[\dX]{4}\b/i)?.[0].toUpperCase();

function findFaculty(name, faculty, orcids) {
  const [surname, given] = name.split(',').map(part => part.trim());
  if (!surname || !given) return undefined;
  const givenWithoutInitial = given.replace(/(?:\s+\p{L}\.)+$/u, '');
  const matches = faculty.filter(person => nameKey(person.last_name) === nameKey(surname) && (
    nameKey(person.first_name) === nameKey(givenWithoutInitial)
    || nameKey(`${person.first_name} ${person.middle_name || ''}`) === nameKey(given)
  ));
  const orcid = orcids.get(nameKey(name));
  const byOrcid = orcid ? faculty.filter(person => orcidKey(person.orcid) === orcid) : [];
  if (byOrcid.length === 1) {
    if (matches.length && !matches.some(person => person.id === byOrcid[0].id)) return undefined;
    return byOrcid[0].id;
  }
  return matches.length === 1 ? matches[0].id : undefined;
}

// The workbook uses exact dates, month/year, year only, and conference date ranges.
function sourceDate(value) {
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim();
  const year = Number(text.match(/\b(?:19|20)\d{2}\b/)?.[0]) || null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return { text, year, date: parsePublicationDate(text) };
  const parts = text.match(/^([a-z]+)\.?\s+(\d{1,2})(?:\s*[–—-]\s*\d{1,2})?,\s*((?:19|20)\d{2})\b/i);
  const month = parts ? MONTHS.findIndex(name => name.startsWith(parts[1].toLowerCase())) + 1 : 0;
  const date = month ? parsePublicationDate(`${parts[3]}-${String(month).padStart(2, '0')}-${parts[2].padStart(2, '0')}`) : null;
  return { text, year, date };
}

async function readRows(buffer) {
  if (!buffer) throw new BadRequestError('Choose an Excel workbook to import.');
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new BadRequestError('Could not open the workbook. Select a valid .xlsx file.');
  }
  const rows = [];
  const available = SHEETS.filter(spec => workbook.getWorksheet(spec.sheet));
  for (const spec of available) {
    const sheet = workbook.getWorksheet(spec.sheet);
    const headers = new Map();
    sheet.getRow(4).eachCell((cell, col) => headers.set(cell.text.trim().replace(/ \(if (?:has|have)\)$/, ''), col));
    const required = ['Instructor', spec.title];
    if (spec.kind === 'publication') required.push('Date Published');
    if (spec.kind === 'dissemination') required.push('Status', 'Date of Presentation', 'Title of the Conference');
    if (required.some(header => !headers.has(header))) {
      throw new BadRequestError(`The headers on “${spec.sheet}” do not match the EVSU Research Records format.`);
    }
    sheet.eachRow((row, number) => {
      if (number <= 4) return;
      const cell = header => headers.has(header) ? row.getCell(headers.get(header)) : null;
      const get = header => cell(header)?.text.trim() || '';
      const name = get('Instructor');
      const title = get(spec.title);
      if (!name && !title) return;
      if (rows.length >= MAX_ROWS) throw new BadRequestError(`Import supports up to ${MAX_ROWS} records per workbook.`);
      rows.push({ ...spec, number, name, title, get, cell });
    });
  }
  const orcids = new Map();
  const profiles = [];
  const index = workbook.getWorksheet('Summary Index');
  if (index) {
    const columns = new Map();
    index.getRow(4).eachCell((cell, col) => columns.set(cell.text.trim(), col));
    if (!['#', 'Instructor', 'ORCID'].every(header => columns.has(header))) {
      throw new BadRequestError('The Summary Index headers do not match the EVSU Research Records format.');
    }
    index.eachRow((row, number) => {
      if (number <= 4) return;
      const cell = header => columns.has(header) ? row.getCell(columns.get(header)) : null;
      const value = header => cell(header)?.text.trim() || '';
      if (!/^\d+$/.test(value('#'))) return;
      const name = value('Instructor');
      if (!name) return;
      const rawOrcid = value('ORCID');
      const orcid = orcidKey(rawOrcid);
      if (orcid) {
        const key = nameKey(name);
        if (!orcids.has(key)) orcids.set(key, orcid);
        else if (orcids.get(key) !== orcid) orcids.set(key, null);
      }
      profiles.push({ number, name, orcid, rawOrcid, rank: value('Academic Rank'),
        department: value('College / Department'), campus: value('Campus'),
        scholar: cell('Google Scholar URL')?.hyperlink || value('Google Scholar URL') });
    });
  }
  if (!rows.length && !profiles.length) throw new BadRequestError('The workbook contains no EVSU accomplishment or faculty profile rows to import.');
  return { rows, orcids, profiles };
}

function firstLink(row, ...headers) {
  for (const header of headers) {
    const value = row.cell(header)?.hyperlink || row.get(header);
    if (!/^https?:\/\//i.test(value)) continue;
    try { return safeExternalUrl(value); } catch { /* Try the next source column. */ }
  }
  return null;
}

function buildRecord(row, faculty, orcids, instructorId) {
  const { get, title, kind } = row;
  if (!title) throw new BadRequestError('Title is missing.');
  if (title.length > (kind === 'publication' ? 500 : 300)) throw new BadRequestError('Title is too long for the record type.');
  const base = { instructor_id: instructorId, title };
  if (kind === 'publication') {
    const { date, year, text } = sourceDate(row.cell('Date Published')?.value);
    if (!year || year > new Date().getFullYear()) throw new BadRequestError('Publication year is missing or invalid.');
    const workbookStatus = get('Publication Status');
    if (workbookStatus && workbookStatus.toLowerCase() !== 'published') throw new BadRequestError('Publication status is not supported by this workbook import.');
    const facultyNames = get('Co-Author(s) — Faculty').split(/[;\n]+/).map(name => name.trim()).filter(Boolean);
    const coAuthors = facultyNames.map(name => findFaculty(name, faculty, orcids));
    const external = get('Other Co-Author(s) — Full Name and School');
    const externalAuthors = normalizeExternalCoAuthors(external);
    const notes = [];
    if (new Set(text.match(/\b(?:19|20)\d{2}\b/g)).size > 1) {
      notes.push(`The workbook gives multiple publication years. The first listed year (${year}) was used.`);
    }
    if (coAuthors.some(id => !id)) notes.push('One or more faculty co-authors could not be matched.');
    if (external && !externalAuthors) notes.push('External co-authors require full names and schools in the publication form.');
    const indexing = get('Indexing');
    const indexes = Object.keys(INDEX_PATTERNS).filter(index => INDEX_PATTERNS[index].test(indexing));
    return {
      year, notes,
      body: { ...base, publication_type: row.subtype, publication_date: date, index_type: indexes,
        journal_name: get('Journal Name'), volume_no: get('Volume No.'), issue_no: get('Issue No.'),
        publisher: get('Publisher'), isbn: get('ISBN'), url: firstLink(row, 'URL', 'Publication File (PDF)'),
        co_author_ids: [...new Set(coAuthors.filter(id => id && id !== instructorId))], co_authors: externalAuthors || undefined },
      reconcileCoAuthors: Boolean(row.cell('Co-Author(s) — Faculty')) && coAuthors.every(Boolean),
      reconcileExternalAuthors: Boolean(row.cell('Other Co-Author(s) — Full Name and School')) && externalAuthors !== null,
    };
  }
  if (kind === 'tech_transfer') {
    const proposal = get('Originating Proposal');
    const link = firstLink(row, 'MOV / Drive Link');
    const source = get('Description');
    const description = [source, proposal && `Originating proposal: ${proposal}`, link && `Evidence: ${link}`]
      .filter(Boolean).join('\n');
    const application = title.match(/\(IPOPHL (?:Industrial Design )?App No\. ([\w/-]+)\)/i)?.[1];
    const filed = source.match(/^(Patent|Industrial design) application received (.+)/i);
    const registration = source.match(/^Registered Utility Model .*?; Registered (.+)/i);
    const ipStatus = registration ? 'granted' : (application || filed ? 'filed' : 'none');
    const ipType = registration ? 'utility_model' : (filed ? filed[1].toLowerCase().replace(' ', '_') : null);
    return { body: { ...base, description, stage: 'for_assessment', status: 'active', ip_status: ipStatus,
      ip_type: ipType, ip_application_no: application, ip_filing_date: sourceDate(filed?.[2]).date,
      ip_grant_date: sourceDate(registration?.[1]).date, transfer_mode: null, partner_type: null }, notes: [] };
  }
  const status = get('Status');
  if (!/^presented\b/i.test(status)) throw new BadRequestError('Conference status must be presented.');
  const reach = get('Type').toLowerCase();
  const venue = get('Title of the Conference');
  const organizer = get('Organizer');
  if (venue.length > 200 || organizer.length > 200) throw new BadRequestError('Conference title or organizer exceeds 200 characters.');
  const { date, text } = sourceDate(row.cell('Date of Presentation')?.value);
  const evidence = firstLink(row, 'Upload Documents') || get('Upload Documents');
  const description = [text && `Date in workbook: ${text}`, reach && !PRESENTATION_TYPES.includes(reach) && `Reach in workbook: ${get('Type')}`,
    status.toLowerCase() !== 'presented' && status, evidence && `Evidence reference: ${evidence}`].filter(Boolean).join('\n');
  if (description.length > 1000) throw new BadRequestError('Conference notes exceed 1,000 characters.');
  return { body: { ...base, type: 'conference_presentation', conference_status: 'presented',
    presentation_type: PRESENTATION_TYPES.includes(reach) ? reach : null, event_date: date,
    venue_or_outlet: venue || null, organizer: organizer || null, url: firstLink(row, 'URL', 'Upload Documents'), description }, notes: [] };
}

const writers = {
  publication: publicationService,
  dissemination: disseminationService,
  tech_transfer: techTransferService,
};

function sourceKey(row, instructorId) {
  return [row.kind, row.subtype, instructorId, nameKey(row.title)].join('|');
}

async function updateRecord(row, id, record, conn) {
  const { body, year } = record;
  let fields = { title: body.title };
  let changedCoAuthors = false;
  if (row.kind === 'publication') {
    fields = { ...fields, publication_date: body.publication_date, publication_year: year,
      publication_status: 'published', status: statusColumnFor('published') };
    const headings = { journal_name: 'Journal Name', volume_no: 'Volume No.', issue_no: 'Issue No.', publisher: 'Publisher', isbn: 'ISBN' };
    const typeFields = typeFieldValues(body.publication_type, body);
    for (const [field, header] of Object.entries(headings)) {
      if (row.cell(header)) fields[field] = typeFields[field];
    }
    if (row.cell('Indexing')) fields.index_type = normalizeIndexTypes(body.index_type);
    if (row.cell('URL') || row.cell('Publication File (PDF)')) fields.url = body.url;
    if (record.reconcileExternalAuthors) fields.co_authors = body.co_authors ?? null;
    if (record.reconcileCoAuthors) {
      const current = await publications.findCoAuthorIds(id, conn);
      const desired = new Set(body.co_author_ids);
      changedCoAuthors = current.length !== desired.size || current.some(value => !desired.has(value));
      if (changedCoAuthors) await publications.setCoAuthors(id, body.co_author_ids, conn);
    }
  } else if (row.kind === 'dissemination') {
    fields = { ...fields, conference_status: body.conference_status, event_date: body.event_date,
      venue_or_outlet: body.venue_or_outlet, description: body.description || null };
    if (row.cell('Type')) fields.presentation_type = body.presentation_type;
    if (row.cell('Organizer')) fields.organizer = body.organizer;
    if (row.cell('URL') || row.cell('Upload Documents')) fields.url = body.url;
  } else {
    if (row.cell('Description') || row.cell('Originating Proposal') || row.cell('MOV / Drive Link')) fields.description = body.description || null;
    if (body.ip_status !== 'none') fields.ip_status = body.ip_status;
    for (const field of ['ip_type', 'ip_application_no', 'ip_filing_date', 'ip_grant_date']) {
      if (body[field]) fields[field] = body[field];
    }
  }
  return repository.patchImportedRecord(row.kind, id, fields, changedCoAuthors, conn);
}

const campusKey = value => nameKey(value.replace(/^EVSU\b[\s–—-]*/i, '').replace(/\s+campus$/i, ''));
const departmentKey = value => nameKey(value.replace(/\s+department$/i, '').replace(/\s+\([A-Z][A-Z0-9]{1,9}\)$/, ''));

function departmentMatches(label, unit) {
  const key = departmentKey(label);
  if ([unit.name, unit.college].some(value => departmentKey(value) === key)) return true;
  const acronym = label.match(/\(([A-Z][A-Z0-9]{1,9})\)(?:\s+department)?$/i)?.[1];
  return Boolean(acronym) && departmentKey(unit.name) === nameKey(acronym);
}

async function updateProfiles(matches, people, result, conn) {
  if (!matches.length) return;
  const departments = await repository.importDepartments(conn);
  const campuses = await repository.importCampuses(conn);
  const profileCounts = new Map();
  for (const { instructorId } of matches) profileCounts.set(instructorId, (profileCounts.get(instructorId) ?? 0) + 1);
  for (const { profile, instructorId, location } of matches) {
    const person = people.get(instructorId);
    if (!person) {
      result.skipped.push({ ...location, message: `No unique faculty match for “${profile.name}”.` });
      continue;
    }
    if (profileCounts.get(instructorId) > 1) {
      result.skipped.push({ ...location, message: 'Multiple Summary Index rows match this faculty profile.' });
      continue;
    }
    const warn = message => result.warnings.push({ ...location, message });
    const [last, given] = profile.name.split(',').map(part => part.trim());
    const initial = given.match(/^(.*)\s+(\p{L}\.)$/u);
    const existingGiven = given.slice(0, person.first_name.length);
    const existingMiddle = given.slice(person.first_name.length).trim();
    const canSplit = !initial && given[person.first_name.length] === ' '
      && nameKey(existingGiven) === nameKey(person.first_name);
    const fields = { first_name: initial?.[1] ?? (canSplit ? existingGiven : given),
      middle_name: initial?.[2] ?? (canSplit ? existingMiddle : null), last_name: last };
    if (profile.rank) {
      fields.academic_rank = profile.rank.replace(/\s+\(.+\)$/, '');
      if (fields.academic_rank !== profile.rank) warn('The academic rank was imported without its parenthetical note.');
    }
    if (profile.orcid) fields.orcid = profile.orcid;
    else if (profile.rawOrcid) warn('ORCID could not be read from this cell.');
    if (profile.scholar) {
      try { fields.google_scholar_url = safeExternalUrl(profile.scholar, 'Google Scholar URL', { maxLength: 255 }); }
      catch (err) { warn(err.message); }
    }
    if (profile.campus) {
      const campus = campuses.find(unit => campusKey(unit.name) === campusKey(profile.campus));
      if (campus) fields.campus = campus.name;
      else warn(`Campus “${profile.campus}” is missing from the configured campuses.`);
    }
    if (profile.department) {
      const candidates = departments.filter(unit => departmentMatches(profile.department, unit)
        && (!profile.campus || (unit.campus && campusKey(unit.campus) === campusKey(profile.campus))));
      const match = candidates.find(unit => unit.id === person.department_id) ?? (candidates.length === 1 ? candidates[0] : null);
      if (match) {
        fields.department_id = match.id;
        if (person.department_id !== match.id) fields.program_id = null;
      } else warn(`No unique configured department matches “${profile.department}” for this campus.`);
    }
    if (Object.entries(fields).some(([key, value]) => typeof value === 'string' && value.length >
        (key === 'google_scholar_url' ? 255 : key === 'campus' || key === 'orcid' ? 50 : 100))) {
      result.skipped.push({ ...location, message: 'One or more profile fields exceed the allowed length.' });
      continue;
    }
    if (await repository.patchImportFaculty(instructorId, fields, conn)) result.profilesUpdated += 1;
  }
}

async function importWorkbook(buffer, user) {
  const { rows, orcids, profiles } = await readRows(buffer);
  const faculty = await repository.findImportFaculty();
  const candidates = rows.map(row => ({ row, instructorId: findFaculty(row.name, faculty, orcids) }));
  const profileMatches = profiles.map(profile => ({ profile, instructorId: findFaculty(profile.name, faculty, orcids),
    location: { sheet: 'Summary Index', row: profile.number } }));
  const ids = [...new Set([...candidates, ...profileMatches].map(record => record.instructorId).filter(Boolean))].sort((a, b) => a - b);
  const multiplicity = new Map();
  for (const { row, instructorId } of candidates) {
    const key = sourceKey(row, instructorId);
    multiplicity.set(key, (multiplicity.get(key) ?? 0) + 1);
  }
  return withTransaction(async conn => {
    const locked = ids.length ? await repository.lockImportFaculty(ids, conn) : new Set();
    const people = new Map(faculty.filter(person => locked.has(person.id)).map(person => [person.id, person]));
    const result = { imported: 0, updated: 0, profilesUpdated: 0, duplicates: 0, skipped: [], warnings: [] };
    await updateProfiles(profileMatches, people, result, conn);
    for (const { row, instructorId } of candidates) {
      const location = { sheet: row.sheet, row: row.number };
      try {
        if (!locked.has(instructorId)) throw new BadRequestError(`No unique faculty match for “${row.name}”.`);
        const record = buildRecord(row, faculty, orcids, instructorId);
        const { body, year, notes } = record;
        const matches = await repository.findImportedRecord(row.kind, body, year, conn);
        const exact = matches.filter(match => match.exact_match);
        const uniqueInWorkbook = multiplicity.get(sourceKey(row, instructorId)) === 1;
        const eligible = exact.length || !uniqueInWorkbook ? exact : matches;
        if (eligible.length > 1) throw new BadRequestError('Multiple research records match this row.');
        if (eligible.length === 1) {
          const changed = await updateRecord(row, eligible[0].id, record, conn);
          result[changed ? 'updated' : 'duplicates'] += 1;
        } else {
          await writers[row.kind].create(body, user, { conn, importedYear: year, allowUnknownReach: true, importFacultyId: instructorId });
          result.imported += 1;
        }
        for (const message of notes) result.warnings.push({ ...location, message });
      } catch (err) {
        if (!(err instanceof AppError) || !err.expose) throw err;
        result.skipped.push({ ...location, message: err.message });
      }
    }
    return result;
  });
}

module.exports = { importWorkbook };
