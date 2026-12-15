jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/verificationRepository', () => ({
  count:                 jest.fn(),
  findQueueRows:         jest.fn(),
  countsByStatus:        jest.fn(),
  findRecord:            jest.fn(),
  isPublicationCoAuthor: jest.fn(),
  setDecision:           jest.fn(),
  unverify:              jest.fn(),
  resubmit:              jest.fn(),
}));
jest.mock('../services/notificationService', () => ({ notify: jest.fn() }));

const verifications = require('../repositories/verificationRepository');
const notificationService = require('../services/notificationService');
const VerificationService = require('../services/verificationService');
const VerificationController = require('../controllers/verificationController');
const ExcelJS = require('exceljs');
const { validateDecision, verifiedClause, isVerifiableType } = require('../domain/verification');

beforeEach(() => {
  jest.resetAllMocks();
  verifications.setDecision.mockResolvedValue({ affectedRows: 1 });
  verifications.unverify.mockResolvedValue({ affectedRows: 1 });
});

const ADMIN   = { id: 1, role: 'admin', instructor_id: null };
const STAFF   = { id: 2, role: 'staff', instructor_id: 30 };
const OFFICER = { id: 6, role: 'monitoring_viewer', instructor_id: null };
const FACULTY = { id: 3, role: 'faculty', instructor_id: 7 };
const COORD   = { id: 4, role: 'coordinator', instructor_id: 8 };

const record = (over = {}) => ({
  id: 5, instructor_id: 7, title: 'A Paper', verification_status: 'for_verification', owner_user_id: 3, updated_at: new Date('2026-01-01T12:00:00Z'), ...over,
});

it('exports matching accomplishments without pagination as an Excel workbook', async () => {
  verifications.findQueueRows.mockResolvedValue([{
    title: 'A Paper', record_type: 'publication', first_name: 'Ana', last_name: 'Cruz',
    verification_status: 'verified', record_date: new Date('2026-10-08T16:00:00Z'),
  }]);
  const req = { query: { type: 'publication', status: 'verified', search: '  Cruz ', page: '3' } };
  const res = { attachment: jest.fn(), send: jest.fn() };
  const next = jest.fn();

  await VerificationController.exportAccomplishments(req, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(verifications.findQueueRows).toHaveBeenCalledWith({ types: ['publication'], status: 'verified', search: 'Cruz' });
  expect(res.attachment).toHaveBeenCalledWith('research-accomplishments.xlsx');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(res.send.mock.calls[0][0]);
  const sheet = workbook.getWorksheet('Research Accomplishments');
  expect(sheet.getCell('A2').value).toBe('A Paper');
  expect(sheet.getCell('C2').value).toBe('Ana Cruz');
  expect(sheet.getCell('F2').value).toBe('2026-10-09');
  expect(sheet.getCell('G2').value).toBe('Verified');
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
  it.each([ADMIN, STAFF])('lets $role verify a record and tells the owner', async (verifier) => {
    verifications.findRecord.mockResolvedValue(record());

    const result = await VerificationService.decide('publication', 5, { action: 'verify' }, verifier);

    expect(verifications.setDecision).toHaveBeenCalledWith('publication', 5, { status: 'verified', remarks: null, userId: verifier.id, previousStatus: 'for_verification', updatedAt: record().updated_at });
    expect(notificationService.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 3 }));
    expect(result.newValues.verification_status).toBe('verified');
  });

  it('does not notify the owner if another decision changed the record', async () => {
    verifications.findRecord.mockResolvedValue(record());
    verifications.setDecision.mockResolvedValue({ affectedRows: 0 });
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, ADMIN))
      .rejects.toMatchObject({ status: 409 });
    expect(notificationService.notify).not.toHaveBeenCalled();
  });

  it('refuses faculty, coordinators and the M&E Officer', async () => {
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, OFFICER)).rejects.toMatchObject({ status: 403 });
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
    verifications.findQueueRows.mockResolvedValue([{ record_type: 'publication', id: 5 }]);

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

describe('VerificationService.verifyAll', () => {
  const queue = [
    { record_type: 'publication', id: 5, title: 'A Paper' },
    { record_type: 'publication', id: 6, title: 'My Own Paper' },
    { record_type: 'dissemination', id: 9, title: 'A Talk' },
  ];

  beforeEach(() => {
    verifications.findQueueRows.mockResolvedValue(queue);
    verifications.findRecord.mockImplementation(async (type, id) => (
      id === 6 ? record({ id, instructor_id: STAFF.instructor_id }) : record({ id })
    ));
    verifications.count.mockResolvedValue(1);
  });

  it('verifies every waiting record matching the type and search, skipping the verifier\'s own', async () => {
    const result = await VerificationService.verifyAll({ type: 'publication', search: '  Paper ' }, STAFF);

    expect(verifications.findQueueRows).toHaveBeenCalledWith(
      { types: ['publication'], status: 'for_verification', search: 'Paper' },
      { perPage: 500, offset: 0 },
      { oldestFirst: true },
    );
    expect(result.verified).toBe(2);
    expect(result.skipped).toEqual([
      { type: 'publication', id: 6, title: 'My Own Paper', reason: 'You cannot verify a record you are an author of.' },
    ]);
    expect(result.remaining).toBe(1);
    expect(verifications.setDecision).toHaveBeenCalledTimes(2);
    expect(verifications.setDecision).toHaveBeenCalledWith('publication', 5, expect.objectContaining({ status: 'verified' }));
  });

  it('only ever works the waiting queue, whatever status is asked for', async () => {
    await VerificationService.verifyAll({ status: 'returned' }, ADMIN);
    expect(verifications.findQueueRows.mock.calls[0][0].status).toBe('for_verification');
  });

  it('skips a record that changed meanwhile instead of failing the batch', async () => {
    verifications.setDecision.mockResolvedValueOnce({ affectedRows: 0 }).mockResolvedValue({ affectedRows: 1 });
    const result = await VerificationService.verifyAll({}, ADMIN);
    expect(result.verified).toBe(2);
    expect(result.skipped[0]).toMatchObject({ id: 5, reason: expect.stringMatching(/changed/) });
  });

  it.each([['faculty', FACULTY], ['a coordinator', COORD], ['the M&E Officer', OFFICER]])(
    'refuses %s', async (_label, who) => {
      await expect(VerificationService.verifyAll({}, who)).rejects.toThrow('Only ORME can verify records.');
      expect(verifications.setDecision).not.toHaveBeenCalled();
    });
});

describe('VerificationService.unverify', () => {
  const verified = (over = {}) => record({ verification_status: 'verified', ...over });

  it('lets an admin send a verified record back to the queue and tells the owner', async () => {
    verifications.findRecord.mockResolvedValue(verified());

    const result = await VerificationService.unverify('publication', 5, ADMIN);

    expect(verifications.unverify).toHaveBeenCalledWith('publication', 5, { updatedAt: verified().updated_at });
    expect(notificationService.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 3, title: 'Publication marked as unverified' }));
    expect(result).toEqual({
      oldValues: { verification_status: 'verified' },
      newValues: { verification_status: 'for_verification' },
    });
  });

  it.each([STAFF, OFFICER, FACULTY, COORD])('refuses $role', async (user) => {
    verifications.findRecord.mockResolvedValue(verified());
    await expect(VerificationService.unverify('publication', 5, user)).rejects.toMatchObject({ status: 403 });
    expect(verifications.unverify).not.toHaveBeenCalled();
  });

  it.each(['for_verification', 'returned'])('refuses a record that is %s', async (status) => {
    verifications.findRecord.mockResolvedValue(verified({ verification_status: status }));
    await expect(VerificationService.unverify('publication', 5, ADMIN)).rejects.toMatchObject({ status: 409 });
    expect(verifications.unverify).not.toHaveBeenCalled();
  });

  it('refuses an unknown type or a missing record', async () => {
    await expect(VerificationService.unverify('policy', 5, ADMIN)).rejects.toMatchObject({ status: 400 });
    verifications.findRecord.mockResolvedValue(null);
    await expect(VerificationService.unverify('publication', 5, ADMIN)).rejects.toMatchObject({ status: 404 });
  });

  it('reports a conflict and notifies no one when the record changed meanwhile', async () => {
    verifications.findRecord.mockResolvedValue(verified());
    verifications.unverify.mockResolvedValue({ affectedRows: 0 });
    await expect(VerificationService.unverify('publication', 5, ADMIN)).rejects.toMatchObject({ status: 409 });
    expect(notificationService.notify).not.toHaveBeenCalled();
  });
});

describe('POST /verifications/:type/:id/unverify route', () => {
  const router = require('../routes/verifications');
  const layer = router.stack.find(l => l.route?.path === '/:type/:id/unverify' && l.route.methods.post);

  it('is guarded by an admin-only role check before the controller', () => {
    expect(layer).toBeDefined();
    const [roleGuard] = layer.route.stack.map(s => s.handle);
    const next = jest.fn();
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    roleGuard({ user: STAFF }, res, next);
    expect(next).not.toHaveBeenCalled();
    roleGuard({ user: ADMIN }, res, next);
    expect(next).toHaveBeenCalled();
  });
});

describe('VerificationService.decide: a login linked to its holder\'s faculty profile', () => {
  // The admin login of a person whose research is on a separate faculty login (migration 113).
  const LINKED_ADMIN = { id: 46, role: 'admin', instructor_id: null, linked_faculty_id: 54 };

  it('refuses to verify the person\'s own record held by the other login', async () => {
    verifications.findRecord.mockResolvedValue(record({ instructor_id: 54, owner_user_id: 115 }));
    await expect(VerificationService.decide('tech_transfer', 34, { action: 'verify' }, LINKED_ADMIN))
      .rejects.toMatchObject({ status: 403 });
    expect(verifications.setDecision).not.toHaveBeenCalled();
  });

  it('refuses a publication the person co-authored', async () => {
    verifications.findRecord.mockResolvedValue(record({ instructor_id: 7 }));
    verifications.isPublicationCoAuthor.mockImplementation(async (_id, facultyId) => facultyId === 54);
    await expect(VerificationService.decide('publication', 5, { action: 'verify' }, LINKED_ADMIN))
      .rejects.toMatchObject({ status: 403 });
  });

  it('still verifies other people\'s records', async () => {
    verifications.findRecord.mockResolvedValue(record({ instructor_id: 7 }));
    verifications.isPublicationCoAuthor.mockResolvedValue(false);
    await VerificationService.decide('publication', 5, { action: 'verify' }, LINKED_ADMIN);
    expect(verifications.setDecision).toHaveBeenCalled();
  });

  it('skips the person\'s own records in Verify All and reports why', async () => {
    verifications.findQueueRows.mockResolvedValue([{ record_type: 'tech_transfer', id: 34, title: 'Own transfer' }]);
    verifications.findRecord.mockResolvedValue(record({ instructor_id: 54, owner_user_id: 115 }));
    verifications.count.mockResolvedValue(1);
    const result = await VerificationService.verifyAll({}, LINKED_ADMIN);
    expect(result.verified).toBe(0);
    expect(result.skipped).toEqual([expect.objectContaining({ id: 34, reason: 'You cannot verify a record you are an author of.' })]);
  });
});
