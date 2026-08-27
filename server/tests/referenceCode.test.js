jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/proposalRepository', () => ({
  findForReferenceCode: jest.fn(),
  findMaxReferenceSeq:  jest.fn(),
  setReferenceCode:     jest.fn(),
}));

const proposalRepository = require('../repositories/proposalRepository');
const { codePrefix, ensureReferenceCode } = require('../utils/referenceCode');

describe('codePrefix', () => {
  it('builds the documented shape for each submission type', () => {
    expect(codePrefix('proposal', 2026, 1)).toBe('PROP-2026-Q1-');
    expect(codePrefix('complete_paper', 2026, 3)).toBe('CP-2026-Q3-');
  });

  it.each([
    ['an unknown submission type', 'poster', 2026, 1],
    ['no cycle year',              'proposal', null, 1],
    ['no quarter',                 'proposal', 2026, null],
  ])('returns null for %s', (_label, type, year, quarter) => {
    expect(codePrefix(type, year, quarter)).toBeNull();
  });
});

/**
 * A code is minted once, at the submit gate, and never changes — re-deriving it
 * on edit would break every citation already made of it. These tests pin that
 * "once", the sequence arithmetic, and the fact that the caller's transaction
 * connection reaches every statement (without it the FOR UPDATE range lock is
 * released immediately and two concurrent submissions can mint the same code).
 */
describe('ensureReferenceCode', () => {
  const CONN = { __transaction: true };

  beforeEach(() => jest.clearAllMocks());

  it('mints the first code of a cycle as 0001', async () => {
    proposalRepository.findForReferenceCode.mockResolvedValue({
      reference_code: null, submission_type: 'proposal', cycle_year: 2026, quarter: 1,
    });
    proposalRepository.findMaxReferenceSeq.mockResolvedValue({ maxSeq: null });

    expect(await ensureReferenceCode(CONN, 13)).toBe('PROP-2026-Q1-0001');
    expect(proposalRepository.setReferenceCode).toHaveBeenCalledWith(13, 'PROP-2026-Q1-0001', CONN);
  });

  it('continues the sequence from the highest already minted', async () => {
    proposalRepository.findForReferenceCode.mockResolvedValue({
      reference_code: null, submission_type: 'complete_paper', cycle_year: 2026, quarter: 3,
    });
    proposalRepository.findMaxReferenceSeq.mockResolvedValue({ maxSeq: 6 });

    expect(await ensureReferenceCode(CONN, 13)).toBe('CP-2026-Q3-0007');
  });

  it('pads to four digits and keeps going past them rather than truncating', async () => {
    proposalRepository.findForReferenceCode.mockResolvedValue({
      reference_code: null, submission_type: 'proposal', cycle_year: 2026, quarter: 1,
    });
    proposalRepository.findMaxReferenceSeq.mockResolvedValue({ maxSeq: 9999 });

    expect(await ensureReferenceCode(CONN, 13)).toBe('PROP-2026-Q1-10000');
  });

  it('scopes the sequence lookup to this cycle prefix only', async () => {
    proposalRepository.findForReferenceCode.mockResolvedValue({
      reference_code: null, submission_type: 'proposal', cycle_year: 2026, quarter: 4,
    });
    proposalRepository.findMaxReferenceSeq.mockResolvedValue({ maxSeq: 2 });

    await ensureReferenceCode(CONN, 13);
    expect(proposalRepository.findMaxReferenceSeq).toHaveBeenCalledWith('PROP-2026-Q4-', CONN);
  });

  it('passes the caller transaction to every statement, so FOR UPDATE holds', async () => {
    proposalRepository.findForReferenceCode.mockResolvedValue({
      reference_code: null, submission_type: 'proposal', cycle_year: 2026, quarter: 1,
    });
    proposalRepository.findMaxReferenceSeq.mockResolvedValue({ maxSeq: 0 });

    await ensureReferenceCode(CONN, 13);
    for (const call of [
      proposalRepository.findForReferenceCode,
      proposalRepository.findMaxReferenceSeq,
      proposalRepository.setReferenceCode,
    ]) {
      expect(call.mock.calls[0].at(-1)).toBe(CONN);
    }
  });

  it('is a no-op when the submission already carries a code', async () => {
    proposalRepository.findForReferenceCode.mockResolvedValue({
      reference_code: 'PROP-2025-Q2-0031', submission_type: 'proposal', cycle_year: 2026, quarter: 1,
    });

    expect(await ensureReferenceCode(CONN, 13)).toBeNull();
    expect(proposalRepository.findMaxReferenceSeq).not.toHaveBeenCalled();
    expect(proposalRepository.setReferenceCode).not.toHaveBeenCalled();
  });

  it('is a no-op for a draft whose cycle is not decided yet', async () => {
    // An unnumbered draft is a valid state, not an error.
    proposalRepository.findForReferenceCode.mockResolvedValue({
      reference_code: null, submission_type: 'proposal', cycle_year: null, quarter: null,
    });

    expect(await ensureReferenceCode(CONN, 13)).toBeNull();
    expect(proposalRepository.setReferenceCode).not.toHaveBeenCalled();
  });

  it('is a no-op for a proposal that does not exist', async () => {
    proposalRepository.findForReferenceCode.mockResolvedValue(undefined);

    expect(await ensureReferenceCode(CONN, 999999)).toBeNull();
    expect(proposalRepository.setReferenceCode).not.toHaveBeenCalled();
  });
});
