jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/verificationRepository', () => ({
  count:                 jest.fn(),
  findPage:              jest.fn(),
  countsByStatus:        jest.fn(),
  findRecord:            jest.fn(),
  isPublicationCoAuthor: jest.fn(),
  setDecision:           jest.fn(),
  resubmit:              jest.fn(),
}));
jest.mock('../services/notificationService', () => ({ notify: jest.fn() }));

const verifications = require('../repositories/verificationRepository');
const notificationService = require('../services/notificationService');
const VerificationService = require('../services/verificationService');
const { validateDecision, verifiedClause, isVerifiableType } = require('../domain/verification');

beforeEach(() => {
  jest.resetAllMocks();
  verifications.setDecision.mockResolvedValue({ affectedRows: 1 });
});

const ADMIN   = { id: 1, role: 'admin', instructor_id: null };
const STAFF   = { id: 2, role: 'staff', instructor_id: 30 };
const OFFICER = { id: 6, role: 'monitoring_viewer', instructor_id: null };
const FACULTY = { id: 3, role: 'faculty', instructor_id: 7 };
const COORD   = { id: 4, role: 'coordinator', instructor_id: 8 };

const record = (over = {}) => ({
  id: 5, instructor_id: 7, title: 'A Paper', verification_status: 'for_verification', owner_user_id: 3, updated_at: new Date('2026-01-01T12:00:00Z'), ...over,
});

describe('verification domain', () => {
  it('requires remarks to return a record', () => {
    expect(validateDecision({ action: 'return', remarks: '  ' })).toHaveLength(1);
    expect(validateDecision({ action: 'return', remarks: 'Attach the DOI.' })).toEqual([]);
    expect(validateDecision({ action: 'verify' })).toEqual([]);
  });

  it('rejects an unknown action', () => {
    expect(validateDecision({ action: 'approve' })).toHaveLength(1);
  });

  it('builds the verified condition from constants only', () => {
    expect(verifiedClause('p')).toBe("p.verification_status = 'verified'");
    expect(verifiedClause()).toBe("verification_status = 'verified'");
  });

  it('does not treat an inherited property as a type', () => {
    expect(isVerifiableType('toString')).toBe(false);
    expect(isVerifiableType('publication')).toBe(true);
  });
});

describe('VerificationService.decide', () => {
  it.each([ADMIN, OFFICER])('lets $role verify a record and tells the owner', async (verifier) => {
    verifications.findRecord.mockResolvedValue(record());

    const result = await VerificationService.decide('publication', 5, { action: 'verify' }, verifier);

    expect(verifications.setDecision).toHaveBeenCalledWith('publication', 5, { status: 'verified', remarks: null, userId: verifier.id, previousStatus: 'for_verification', updatedAt: record().updated_at });
    expect(notificationService.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 3 }));
    expect(result.newValues.verification_status).toBe('verified');
  });

  it('does not notify the owner if another decision changed the record', async () => {
    verifications.findRecord.mockResolvedValue(record());
    verifications.setDecision.mockResolvedValue({ affectedRows: 0 });
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, OFFICER))
      .rejects.toMatchObject({ status: 409 });
    expect(notificationService.notify).not.toHaveBeenCalled();
  });

  it('refuses faculty and coordinators', async () => {
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, FACULTY)).rejects.toMatchObject({ status: 403 });
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, COORD)).rejects.toMatchObject({ status: 403 });
    expect(verifications.setDecision).not.toHaveBeenCalled();
  });

  it('refuses a verifier who owns the record', async () => {
    verifications.findRecord.mockResolvedValue(record({ instructor_id: 30 }));
    await expect(VerificationService.decide('tech_transfer', 5, { action: 'verify' }, STAFF)).rejects.toMatchObject({ status: 403 });
  });

  it('refuses a verifier who co-authored the publication', async () => {
    verifications.findRecord.mockResolvedValue(record());
    verifications.isPublicationCoAuthor.mockResolvedValue(true);
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, STAFF)).rejects.toMatchObject({ status: 403 });
    expect(verifications.isPublicationCoAuthor).toHaveBeenCalledWith(5, 30);
  });

  it('returns a record with the remarks', async () => {
    verifications.findRecord.mockResolvedValue(record());
    await VerificationService.decide('dissemination', 5, { action: 'return', remarks: ' Upload the certificate. ' }, ADMIN);
    expect(verifications.setDecision).toHaveBeenCalledWith('dissemination', 5, { status: 'returned', remarks: 'Upload the certificate.', userId: 1, previousStatus: 'for_verification', updatedAt: record().updated_at });
  });

  it('requires a returned record to be corrected and resubmitted before verification', async () => {
    verifications.findRecord.mockResolvedValue(record({ verification_status: 'returned' }));

    await expect(
      VerificationService.decide('publication', 5, { action: 'verify' }, ADMIN)
    ).rejects.toMatchObject({
      status: 409,
      message: 'This record must be corrected and resubmitted before it can be verified.',
    });
    expect(verifications.setDecision).not.toHaveBeenCalled();
  });

  it('rejects an unknown type, a missing record and a repeat decision', async () => {
    await expect(VerificationService.decide('policy', 5, { action: 'verify' }, ADMIN)).rejects.toMatchObject({ status: 400 });

    verifications.findRecord.mockResolvedValue(undefined);
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, ADMIN)).rejects.toMatchObject({ status: 404 });

    verifications.findRecord.mockResolvedValue(record({ verification_status: 'verified' }));
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, ADMIN)).rejects.toMatchObject({ status: 409 });
  });
});

describe('VerificationService.afterEdit', () => {
  it('puts a record edited by faculty or a coordinator back in the queue', async () => {
    await VerificationService.afterEdit('publication', 5, FACULTY);
    await VerificationService.afterEdit('commercialization', 6, COORD);
    expect(verifications.resubmit).toHaveBeenCalledWith('publication', 5);
    expect(verifications.resubmit).toHaveBeenCalledWith('commercialization', 6);
  });

  it('leaves the status alone when ORME corrects a record', async () => {
    await VerificationService.afterEdit('publication', 5, ADMIN);
    expect(verifications.resubmit).not.toHaveBeenCalled();
  });
});

describe('VerificationService.list', () => {
  it('defaults to the waiting queue across every type', async () => {
    verifications.count.mockResolvedValue(1);
    verifications.findPage.mockResolvedValue([{ record_type: 'publication', id: 5 }]);

    const result = await VerificationService.list({});

    expect(verifications.count).toHaveBeenCalledWith({
      types: ['publication', 'dissemination', 'tech_transfer', 'commercialization', 'policy_utilization'],
      status: 'for_verification',
      search: null,
    });
    expect(result.data[0].link).toBe('/publications');
    expect(result.meta.total).toBe(1);
  });
});

describe('VerificationService.counts', () => {
  it('returns an all-records total alongside the status counts', async () => {
    verifications.countsByStatus.mockResolvedValue([
      { status: 'for_verification', count: 4 },
      { status: 'returned', count: 2 },
      { status: 'verified', count: 9 },
    ]);

    await expect(VerificationService.counts()).resolves.toEqual({
      for_verification: 4,
      returned: 2,
      verified: 9,
      all: 15,
    });
  });
});
