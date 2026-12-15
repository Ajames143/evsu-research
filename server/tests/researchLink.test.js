jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
// Campus/college scoping has its own tests (orgScope.test.js).
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn(), covers: jest.fn(() => Promise.resolve(true)) }));
jest.mock('../repositories/researchLinkRepository', () => ({
  findResearch:             jest.fn(),
  findParent:               jest.fn(),
  findPapers:               jest.fn(),
  findPublications:         jest.fn(),
  findParentOptions:        jest.fn(),
  findUnlinkedPublications: jest.fn(),
  findPublication:          jest.fn(),
  setParent:                jest.fn(),
  setPublicationResearch:   jest.fn(),
}));
jest.mock('../repositories/proposalRepository', () => ({ findAuthorship: jest.fn() }));

const links = require('../repositories/researchLinkRepository');
const proposals = require('../repositories/proposalRepository');
const ResearchLinkService = require('../services/researchLinkService');

const OWNER = { id: 3, role: 'faculty', instructor_id: 7 };
const OTHER = { id: 4, role: 'faculty', instructor_id: 8 };
const COORD = { id: 5, role: 'coordinator', instructor_id: null };

const PAPER    = { id: 20, instructor_id: 7, submission_type: 'complete_paper', parent_proposal_id: null };
const PROPOSAL = { id: 10, instructor_id: 7, submission_type: 'proposal', parent_proposal_id: null };

beforeEach(() => {
  jest.clearAllMocks();
  links.findPapers.mockResolvedValue([]);
  links.findPublications.mockResolvedValue([]);
  links.findParentOptions.mockResolvedValue([]);
  links.findUnlinkedPublications.mockResolvedValue([]);
});

describe('ResearchLinkService.setParent', () => {
  it('links a complete paper to the owner\'s proposal', async () => {
    links.findResearch.mockImplementation(id => Promise.resolve(id === 20 ? PAPER : PROPOSAL));
    await ResearchLinkService.setParent(20, { parent_proposal_id: '10' }, OWNER);
    expect(links.setParent).toHaveBeenCalledWith(20, 10);
  });

  it('clears the link with null', async () => {
    links.findResearch.mockResolvedValue({ ...PAPER, parent_proposal_id: 10 });
    const { newValues } = await ResearchLinkService.setParent(20, { parent_proposal_id: null }, COORD);
    expect(links.setParent).toHaveBeenCalledWith(20, null);
    expect(newValues.parent_proposal_id).toBeNull();
  });

  it('refuses another researcher, a proposal as child, and someone else\'s proposal as parent', async () => {
    links.findResearch.mockResolvedValue(PAPER);
    await expect(ResearchLinkService.setParent(20, { parent_proposal_id: 10 }, OTHER)).rejects.toMatchObject({ status: 403 });

    links.findResearch.mockResolvedValue(PROPOSAL);
    await expect(ResearchLinkService.setParent(10, { parent_proposal_id: 11 }, OWNER)).rejects.toMatchObject({ status: 400 });

    links.findResearch.mockImplementation(id => Promise.resolve(id === 20 ? PAPER : { ...PROPOSAL, instructor_id: 99 }));
    await expect(ResearchLinkService.setParent(20, { parent_proposal_id: 10 }, COORD)).rejects.toMatchObject({ status: 400 });
    expect(links.setParent).not.toHaveBeenCalled();
  });
});

describe('ResearchLinkService accepted paper', () => {
  const ACCEPTED = { ...PAPER, parent_proposal_id: 10, stage: 'completed', status: 'completed' };

  it('keeps an accepted paper linked to its proposal', async () => {
    links.findResearch.mockResolvedValue(ACCEPTED);
    await expect(ResearchLinkService.setParent(20, { parent_proposal_id: null }, COORD))
      .rejects.toMatchObject({ status: 400, message: expect.stringMatching(/accepted/) });
    await expect(ResearchLinkService.setParent(20, { parent_proposal_id: 11 }, OWNER)).rejects.toMatchObject({ status: 400 });
    expect(links.setParent).not.toHaveBeenCalled();
  });

  it('tells the panel the paper is accepted', async () => {
    links.findResearch.mockResolvedValue(ACCEPTED);
    links.findParent.mockResolvedValue({ id: 10, title: 'P', stage: 'ongoing' });
    links.findPublications.mockResolvedValue([]);
    links.findParentOptions.mockResolvedValue([]);
    links.findUnlinkedPublications.mockResolvedValue([]);
    const result = await ResearchLinkService.get(20, OWNER);
    expect(result.paper_accepted).toBe(true);
  });
});

describe('ResearchLinkService publications', () => {
  it('links and unlinks the owner\'s publication', async () => {
    links.findResearch.mockResolvedValue(PROPOSAL);
    links.findPublication.mockResolvedValue({ id: 5, instructor_id: 7, proposal_id: null });
    await ResearchLinkService.linkPublication(10, 5, OWNER);
    expect(links.setPublicationResearch).toHaveBeenCalledWith(5, 10);

    links.findPublication.mockResolvedValue({ id: 5, instructor_id: 7, proposal_id: 10 });
    await ResearchLinkService.unlinkPublication(10, 5, OWNER);
    expect(links.setPublicationResearch).toHaveBeenCalledWith(5, null);
  });

  it('refuses a publication by another researcher, or unlinking one linked elsewhere', async () => {
    links.findResearch.mockResolvedValue(PROPOSAL);
    links.findPublication.mockResolvedValue({ id: 5, instructor_id: 8, proposal_id: null });
    await expect(ResearchLinkService.linkPublication(10, 5, COORD)).rejects.toMatchObject({ status: 400 });

    links.findPublication.mockResolvedValue({ id: 5, instructor_id: 7, proposal_id: 99 });
    await expect(ResearchLinkService.unlinkPublication(10, 5, OWNER)).rejects.toMatchObject({ status: 404 });
  });
});

describe('ResearchLinkService.get', () => {
  it('gathers the whole project\'s publications and the owner\'s options', async () => {
    links.findResearch.mockResolvedValue(PROPOSAL);
    links.findPapers.mockResolvedValue([{ id: 20 }]);

    const result = await ResearchLinkService.get(10, OWNER);

    expect(links.findPublications).toHaveBeenCalledWith([10, 20]);
    expect(result.can_link).toBe(true);
    expect(links.findUnlinkedPublications).toHaveBeenCalledWith(7);
  });

  it('lets a listed author read but not link, and refuses strangers', async () => {
    links.findResearch.mockResolvedValue(PROPOSAL);
    proposals.findAuthorship.mockResolvedValue({ id: 1 });
    const result = await ResearchLinkService.get(10, OTHER);
    expect(result.can_link).toBe(false);
    expect(result.options).toBeNull();

    proposals.findAuthorship.mockResolvedValue(undefined);
    await expect(ResearchLinkService.get(10, OTHER)).rejects.toMatchObject({ status: 403 });
  });
});
