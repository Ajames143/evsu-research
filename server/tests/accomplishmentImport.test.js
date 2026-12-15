const ExcelJS = require('exceljs');

jest.mock('../data/transaction', () => ({ withTransaction: work => work('transaction') }));
jest.mock('../repositories/verificationRepository', () => ({
  findImportFaculty: jest.fn(), lockImportFaculty: jest.fn(), findImportedRecord: jest.fn(),
  importDepartments: jest.fn(), importCampuses: jest.fn(), patchImportFaculty: jest.fn(), patchImportedRecord: jest.fn(),
}));
jest.mock('../services/publicationService', () => ({ create: jest.fn() }));
jest.mock('../services/disseminationService', () => ({ create: jest.fn() }));
jest.mock('../services/techTransferService', () => ({ create: jest.fn() }));

const repo = require('../repositories/verificationRepository');
const publications = require('../services/publicationService');
const dissemination = require('../services/disseminationService');
const transfers = require('../services/techTransferService');
const { importWorkbook } = require('../services/accomplishmentImportService');

const user = { id: 1, role: 'admin' };

function addSheet(workbook, name, headings, rows) {
  const sheet = workbook.addWorksheet(name);
  sheet.getRow(4).values = headings;
  for (const row of rows) sheet.addRow(row);
}

beforeEach(() => {
  jest.resetAllMocks();
  repo.findImportFaculty.mockResolvedValue([{ id: 77, first_name: 'Ana', last_name: 'Díaz', orcid: '0000-0002-1825-0097' }]);
  repo.lockImportFaculty.mockResolvedValue(new Set([77]));
  repo.findImportedRecord.mockResolvedValue([]);
  repo.importDepartments.mockResolvedValue([{ id: 24, name: 'Education', college: 'College of Education', campus: 'Tanauan' }]);
  repo.importCampuses.mockResolvedValue([{ name: 'Tanauan' }]);
});

it('maps workbook sheets using faculty names and preserves incomplete dates without inventing values', async () => {
  const workbook = new ExcelJS.Workbook();
  addSheet(workbook, 'Summary Index', ['#', 'Instructor', 'Academic Rank', 'College / Department', 'Campus', 'ORCID', 'Google Scholar URL'], [
    [3, 'Diaz-Reyes, Ana Maria', 'Instructor III', 'Education Department', 'EVSU – Tanauan Campus', 'https://orcid.org/0000-0002-1825-0097', 'https://scholar.google.com/citations?user=abc'],
  ]);
  addSheet(workbook, 'Books', ['Inst. #', 'Instructor', 'Title', 'Publisher', 'Date Published'], [
    [3, 'Diaz-Reyes, Ana Maria', 'Research Methods', 'EVSU Press', 'August 2025'],
    [5, 'Santos, Juan', 'Other Book', '', '2025'],
  ]);
  addSheet(workbook, 'Conference Presentations', ['Instructor', 'Title of the Paper', 'Status', 'Date of Presentation', 'Title of the Conference'], [
    ['Diaz, Ana M.', 'Coastal Research', 'Presented', 'March 25–27, 2025', 'Research Conference'],
  ]);
  addSheet(workbook, 'Technology Transfer', ['Instructor', 'Technology / Title', 'Description'], [
    ['Diaz, Ana M.', 'Flood Monitor (IPOPHL App No. 1000)', 'Patent application received October 3, 2024.'],
  ]);
  addSheet(workbook, 'R&D Proposals & Hearings', ['Instructor', 'Research Title'], [['Diaz, Ana M.', 'Proposal']]);

  const result = await importWorkbook(await workbook.xlsx.writeBuffer(), user);

  expect(result).toMatchObject({ imported: 3, duplicates: 0, skipped: [{ sheet: 'Books', row: 6 }] });
  expect(repo.patchImportFaculty).toHaveBeenCalledWith(77, {
    first_name: 'Ana', middle_name: 'Maria', last_name: 'Diaz-Reyes', academic_rank: 'Instructor III',
    department_id: 24, program_id: null, campus: 'Tanauan', orcid: '0000-0002-1825-0097',
    google_scholar_url: 'https://scholar.google.com/citations?user=abc',
  }, 'transaction');
  expect(publications.create).toHaveBeenCalledWith(expect.objectContaining({ instructor_id: 77, publication_type: 'book', publication_date: null }),
    user, expect.objectContaining({ importedYear: 2025, conn: 'transaction' }));
  expect(dissemination.create).toHaveBeenCalledWith(expect.objectContaining({ event_date: '2025-03-25', presentation_type: null }),
    user, expect.objectContaining({ allowUnknownReach: true }));
  expect(transfers.create).toHaveBeenCalledWith(expect.objectContaining({ ip_status: 'filed', ip_type: 'patent', ip_application_no: '1000', ip_filing_date: '2024-10-03' }),
    user, expect.objectContaining({ conn: 'transaction' }));
});

it('updates matching accomplishments in place and counts an identical re-import as unchanged', async () => {
  const workbook = new ExcelJS.Workbook();
  addSheet(workbook, 'Edited Book Chapters', ['Instructor', 'Title', 'Date Published', 'Publisher'], [['Díaz, Ana', 'A chapter', 2024, 'New publisher']]);
  repo.findImportedRecord.mockResolvedValue([{ id: 17, exact_match: 0 }]);
  repo.patchImportedRecord.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  const buffer = await workbook.xlsx.writeBuffer();

  await expect(importWorkbook(buffer, user)).resolves.toMatchObject({ imported: 0, updated: 1, duplicates: 0, skipped: [] });
  expect(repo.patchImportedRecord).toHaveBeenCalledWith('publication', 17, expect.objectContaining({
    publication_year: 2024, publication_date: null, publisher: 'New publisher',
  }), false, 'transaction');
  await expect(importWorkbook(buffer, user)).resolves.toMatchObject({ imported: 0, updated: 0, duplicates: 1, skipped: [] });
  expect(publications.create).not.toHaveBeenCalled();
});

it('assigns the Tanauan department when the workbook includes the BEM acronym', async () => {
  const workbook = new ExcelJS.Workbook();
  addSheet(workbook, 'Summary Index', ['#', 'Instructor', 'Academic Rank', 'College / Department', 'Campus', 'ORCID'], [
    [3, 'Díaz, Ana', '', 'Business, Entrepreneurship, and Management (BEM) Department', 'EVSU – Tanauan Campus', ''],
  ]);
  const name = 'Business, Entrepreneurship, and Management Department';
  const college = 'College of Business and Entrepreneurship';
  repo.importDepartments.mockResolvedValue([
    { id: 23, name, college, campus: 'Main' },
    { id: 25, name, college, campus: 'Tanauan' },
  ]);
  repo.patchImportFaculty.mockResolvedValue(true);

  await expect(importWorkbook(await workbook.xlsx.writeBuffer(), user)).resolves.toMatchObject({
    profilesUpdated: 1, skipped: [], warnings: [],
  });
  expect(repo.patchImportFaculty).toHaveBeenCalledWith(77, expect.objectContaining({ department_id: 25 }), 'transaction');
});
