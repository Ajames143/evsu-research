jest.mock('../repositories/reportRepository', () => ({
  monthlyTrend: jest.fn(),
  budgetDistribution: jest.fn(),
  fundingBySource: jest.fn(),
  publicationsByIndex: jest.fn(),
  publicationsByYear: jest.fn(),
  topPublishers: jest.fn(),
  publicationsByRank: jest.fn(),
  publicationsByCampus: jest.fn(),
  publicationsByCollege: jest.fn(),
  facultyPublicationsMidYear: jest.fn(),
}));

const reports = require('../repositories/reportRepository');
const ReportService = require('../services/reportService');

const ADMIN = { id: 1, role: 'admin' };

beforeEach(() => {
  jest.clearAllMocks();
  reports.monthlyTrend.mockResolvedValue([]);
  reports.budgetDistribution.mockResolvedValue({});
  reports.fundingBySource.mockResolvedValue([]);
  reports.publicationsByIndex.mockResolvedValue([]);
  reports.publicationsByYear.mockResolvedValue([]);
  reports.topPublishers.mockResolvedValue([]);
  reports.publicationsByRank.mockResolvedValue([]);
  reports.publicationsByCampus.mockResolvedValue([]);
  reports.publicationsByCollege.mockResolvedValue([]);
  reports.facultyPublicationsMidYear.mockResolvedValue([]);
});

describe('ReportService shared research filters', () => {
  it('applies complete-paper filters to monthly trends and defaults the year', async () => {
    await ReportService.monthlyTrend(ADMIN, { submission_type: 'complete_paper' });

    const [where, params] = reports.monthlyTrend.mock.calls[0];
    expect(where).toContain('rp.submission_type');
    expect(where).toContain('YEAR(rp.created_at)');
    expect(params).toContain('complete_paper');
    expect(params).toContain(new Date().getFullYear());
  });

  it('applies ongoing and organization filters to budget and funding reports', async () => {
    const query = { track: 'ongoing', department: 'Engineering', campus: 'Main' };
    await ReportService.budgetDistribution(ADMIN, query);
    await ReportService.byFundingSource(ADMIN, query);

    for (const method of [reports.budgetDistribution, reports.fundingBySource]) {
      const [where, params] = method.mock.calls[0];
      // Ongoing means marked Ongoing: an approved proposal is not in it yet.
      expect(where).toContain('rp.stage = "ongoing"');
      expect(where).not.toContain('"approved"');
      expect(where).toContain('d.name');
      expect(params).toEqual(expect.arrayContaining(['Engineering', 'Main']));
    }
  });

  it('forwards publication date and organization filters to every publication view', async () => {
    const query = {
      year: '2026', quarter: '2', date_from: '2026-04-01', date_to: '2026-06-30',
      department: 'Engineering', campus: 'Main',
    };

    const result = await ReportService.publicationStats(ADMIN, query);

    for (const method of [
      reports.publicationsByIndex,
      reports.publicationsByYear,
      reports.topPublishers,
      reports.publicationsByRank,
      reports.publicationsByCampus,
      reports.publicationsByCollege,
    ]) {
      expect(method.mock.calls[0][0]).toBe(query);
    }
    expect(reports.facultyPublicationsMidYear.mock.calls[0][0]).toMatchObject({
      year: 2026,
      quarter: '2',
      dateFrom: '2026-04-01',
      dateTo: '2026-06-30',
      department: 'Engineering',
      campus: 'Main',
    });
    expect(result.midYearSummary.year).toBe(2026);
  });
});
