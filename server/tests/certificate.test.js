const {
  generateCertificateId,
  validateCertificateRequest,
  CERTIFICATE_STATUS,
} = require('../domain/certificate');

describe('Research Certificate Domain Logic', () => {
  describe('generateCertificateId', () => {
    it('generates a unique certificate id formatted RMEO-CERT-YYYY-XXXXX', () => {
      const id = generateCertificateId(2026);
      expect(id).toMatch(/^RMEO-CERT-2026-[2-9A-HJ-NP-Z]{5}$/);
    });

    it('generates distinct IDs on consecutive calls', () => {
      const id1 = generateCertificateId(2026);
      const id2 = generateCertificateId(2026);
      expect(id1).not.toBe(id2);
    });
  });

  describe('validateCertificateRequest', () => {
    it('requires a valid publication id', () => {
      const errors = validateCertificateRequest({ publicationId: null });
      expect(errors).toContain('A valid publication must be selected.');
    });

    it('accepts valid parameters', () => {
      const errors = validateCertificateRequest({
        publicationId: 42,
        purpose: 'nbc_461_promotion',
        remarks: 'For NBC 461 evaluation cycle',
      });
      expect(errors).toHaveLength(0);
    });

    it('rejects overly long remarks', () => {
      const longRemarks = 'a'.repeat(1005);
      const errors = validateCertificateRequest({
        publicationId: 42,
        remarks: longRemarks,
      });
      expect(errors).toContain('Remarks must not exceed 1000 characters.');
    });
  });

  describe('CERTIFICATE_STATUS', () => {
    it('contains pending, approved, ready_for_pickup, and rejected states', () => {
      expect(CERTIFICATE_STATUS.PENDING).toBe('pending');
      expect(CERTIFICATE_STATUS.APPROVED).toBe('approved');
      expect(CERTIFICATE_STATUS.READY_FOR_PICKUP).toBe('ready_for_pickup');
      expect(CERTIFICATE_STATUS.REJECTED).toBe('rejected');
    });
  });
});
