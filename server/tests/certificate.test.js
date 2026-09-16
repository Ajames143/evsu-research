const {
  generateCertificateId,
  validateCertificateRequest,
  isCertificateType,
  canDeleteCertificate,
  CERTIFICATE_STATUS,
  CERTIFICATE_TYPES,
  SOURCE_COLUMNS,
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

  describe('CERTIFICATE_TYPES', () => {
    it('offers the five certificate kinds', () => {
      expect(Object.keys(CERTIFICATE_TYPES)).toEqual(['published', 'completed', 'ongoing', 'ip_products', 'cw']);
    });

    it('points every kind at a known source column', () => {
      for (const { column } of Object.values(CERTIFICATE_TYPES)) {
        expect(SOURCE_COLUMNS).toContain(column);
      }
    });

    it('does not treat an inherited property as a type', () => {
      expect(isCertificateType('toString')).toBe(false);
    });
  });

  describe('validateCertificateRequest', () => {
    it('requires a valid publication id for a Published certificate', () => {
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

    it('rejects an unknown certificate type', () => {
      expect(validateCertificateRequest({ certificateType: 'honorary', sourceId: 1 }))
        .toEqual(['Choose a valid certificate type.']);
    });

    it('requires a research project for a Completed certificate', () => {
      expect(validateCertificateRequest({ certificateType: 'completed' }))
        .toContain('A valid research project must be selected.');
    });

    it('accepts a Creative Work certificate that describes a new work instead of naming one', () => {
      expect(validateCertificateRequest({
        certificateType: 'cw',
        creativeWork: { title: 'Tacloban Tides, a mural', event_date: '2026-02-14' },
      })).toHaveLength(0);
    });

    it('requires a title for a new creative work', () => {
      expect(validateCertificateRequest({ certificateType: 'cw', creativeWork: { title: '  ' } }))
        .toContain('Give the title of the creative work.');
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

  describe('canDeleteCertificate', () => {
    const admin = { id: 1, role: 'admin' };
    const coordinator = { id: 2, role: 'coordinator' };
    const owner = { id: 10, role: 'faculty', instructor_id: 100 };
    const other = { id: 11, role: 'faculty', instructor_id: 101 };
    const director = { id: 3, role: 'director' };
    const cert = status => ({ status, faculty_id: 100, requested_by_user_id: 10 });

    it('lets admins and coordinators delete pending and declined requests', () => {
      for (const user of [admin, coordinator]) {
        expect(canDeleteCertificate(cert('pending'), user).ok).toBe(true);
        expect(canDeleteCertificate(cert('rejected'), user).ok).toBe(true);
      }
    });

    it('never deletes an issued certificate', () => {
      for (const status of ['approved', 'ready_for_pickup']) {
        const result = canDeleteCertificate(cert(status), admin);
        expect(result.ok).toBe(false);
        expect(result.forbidden).toBe(false);
      }
    });

    it('lets the owner withdraw only a pending request', () => {
      expect(canDeleteCertificate(cert('pending'), owner).ok).toBe(true);
      expect(canDeleteCertificate(cert('rejected'), owner)).toMatchObject({ ok: false, forbidden: true });
    });

    it('counts the requester as an owner', () => {
      const requester = { id: 10, role: 'faculty', instructor_id: 999 };
      expect(canDeleteCertificate(cert('pending'), requester).ok).toBe(true);
    });

    it('refuses other faculty and non-owning reviewers', () => {
      expect(canDeleteCertificate(cert('pending'), other)).toMatchObject({ ok: false, forbidden: true });
      expect(canDeleteCertificate(cert('pending'), director)).toMatchObject({ ok: false, forbidden: true });
    });
  });
});
