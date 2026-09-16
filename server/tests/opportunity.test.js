jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../data/transaction', () => ({ withTransaction: (fn) => fn('conn') }));
jest.mock('../repositories/opportunityRepository', () => ({
  findResearch:       jest.fn(),
  findForProposal:    jest.fn(),
  setOfficial:        jest.fn(),
  setSuggested:       jest.fn(),
  setFlag:            jest.fn(),
  summary:            jest.fn(),
  pendingSuggestions: jest.fn(),
}));
jest.mock('../repositories/proposalRepository', () => ({ findAuthorship: jest.fn() }));

const repo = require('../repositories/opportunityRepository');
const proposals = require('../repositories/proposalRepository');
const OpportunityService = require('../services/opportunityService');
const { flagFor, parseRating } = require('../domain/opportunity');

const ADMIN   = { id: 1, role: 'admin', instructor_id: null };
const STAFF   = { id: 2, role: 'staff', instructor_id: null };
const OWNER   = { id: 3, role: 'faculty', instructor_id: 7 };
const OTHER   = { id: 4, role: 'faculty', instructor_id: 8 };
const COORD   = { id: 5, role: 'coordinator', instructor_id: null };
const RESEARCH = { id: 10, instructor_id: 7, title: 'Flood Warning' };

beforeEach(() => {
  jest.clearAllMocks();
  repo.findResearch.mockResolvedValue(RESEARCH);
  repo.findForProposal.mockResolvedValue([]);
});

describe('opportunity domain', () => {
  it('keeps high and medium on the candidate lists', () => {
    expect([flagFor('high'), flagFor('medium'), flagFor('low'), flagFor(null)]).toEqual([1, 1, 0, 0]);
  });

  it('parses ratings', () => {
    expect(parseRating('high')).toBe('high');
    expect(parseRating('')).toBeNull();
    expect(parseRating('huge')).toBeUndefined();
  });
});

describe('OpportunityService.rate', () => {
  it('sets ORME\'s rating and the matching legacy flag', async () => {
    await OpportunityService.rate(10, 'tech_transfer', { rating: 'medium', note: ' ok ' }, STAFF);
    expect(repo.setOfficial).toHaveBeenCalledWith(10, 'tech_transfer', { rating: 'medium', note: 'ok', userId: 2 }, 'conn');
    expect(repo.setFlag).toHaveBeenCalledWith(10, 'tech_transfer', 1, 'conn');
  });

  it('has no flag to sync for the newer pathways', async () => {
    await OpportunityService.rate(10, 'policy', { rating: 'high' }, ADMIN);
    expect(repo.setFlag).not.toHaveBeenCalled();
  });

  it('refuses anyone but ORME, and bad input', async () => {
    await expect(OpportunityService.rate(10, 'policy', { rating: 'high' }, COORD)).rejects.toMatchObject({ status: 403 });
    await expect(OpportunityService.rate(10, 'policy', { rating: 'high' }, OWNER)).rejects.toMatchObject({ status: 403 });
    await expect(OpportunityService.rate(10, 'fame', { rating: 'high' }, ADMIN)).rejects.toMatchObject({ status: 400 });
    await expect(OpportunityService.rate(10, 'policy', { rating: 'huge' }, ADMIN)).rejects.toMatchObject({ status: 400 });
  });
});

describe('OpportunityService.suggest', () => {
  it('lets the researcher suggest on their own work only', async () => {
    await OpportunityService.suggest(10, 'extension', { rating: 'high' }, OWNER);
    expect(repo.setSuggested).toHaveBeenCalledWith(10, 'extension', { rating: 'high', note: null, userId: 3 });

    await expect(OpportunityService.suggest(10, 'extension', { rating: 'high' }, OTHER)).rejects.toMatchObject({ status: 403 });
    await expect(OpportunityService.suggest(10, 'extension', { rating: 'high' }, ADMIN)).rejects.toMatchObject({ status: 403 });
  });
});

describe('OpportunityService.get', () => {
  it('lists every pathway with who may do what', async () => {
    repo.findForProposal.mockResolvedValue([{ dimension: 'publication', official_rating: 'high' }]);

    const forOwner = await OpportunityService.get(10, OWNER);
    expect(forOwner.dimensions).toHaveLength(7);
    expect(forOwner.dimensions.find(d => d.dimension === 'publication').official_rating).toBe('high');
    expect(forOwner).toMatchObject({ can_rate: false, can_suggest: true });

    expect(await OpportunityService.get(10, STAFF)).toMatchObject({ can_rate: true, can_suggest: false });
  });

  it('refuses a faculty member unconnected to the research', async () => {
    proposals.findAuthorship.mockResolvedValue(undefined);
    await expect(OpportunityService.get(10, OTHER)).rejects.toMatchObject({ status: 403 });
  });
});
