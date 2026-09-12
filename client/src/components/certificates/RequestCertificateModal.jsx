import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import { certificatesApi } from '../../api/certificatesApi';
import { useToast } from '../ui/Toast.jsx';
import { parseIndexTypes, PUBLICATION_INDEX_TYPES } from '../../utils/constants.js';

const PURPOSE_OPTIONS = [
  { value: 'nbc_461_promotion', label: 'NBC 461 / Faculty Promotion & Ranking' },
  { value: 'university_accreditation', label: 'University Accreditation & Quality Assurance (AACCUP/CHED)' },
  { value: 'grant_funding_requirement', label: 'Research Grant / External Funding Requirement' },
  { value: 'personal_academic_file', label: 'Personal Academic & Research Portfolio' },
  { value: 'other', label: 'Other Institutional Requirement' },
];

export default function RequestCertificateModal({ open, onClose, publication, onSuccess }) {
  const toast = useToast();
  const [purpose, setPurpose] = useState('nbc_461_promotion');
  const [customPurpose, setCustomPurpose] = useState('');
  const [remarks, setRemarks] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // The modal stays mounted between papers, so clear the previous request's
  // answers when it opens on a new one.
  useEffect(() => {
    if (!open) return;
    setPurpose('nbc_461_promotion');
    setCustomPurpose('');
    setRemarks('');
    setError('');
  }, [open, publication?.id]);

  if (!publication) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const selectedPurpose = purpose === 'other' ? (customPurpose.trim() || 'Other Requirement') : purpose;
      const res = await certificatesApi.request({
        publication_id: publication.id,
        purpose: selectedPurpose,
        remarks: remarks.trim(),
      });

      toast.success('Certificate request submitted! RMEO will review and notify you when ready for pickup.');
      if (onSuccess) onSuccess(res.data.data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit certificate request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const indexList = parseIndexTypes(publication.index_type);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request Research Certification"
      size="md"
      footer={(
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleSubmit}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            {loading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-certificate" />}
            Submit Certificate Request
          </button>
        </div>
      )}
    >
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {error && (
          <div className="alert alert--danger" style={{ fontSize: 'var(--text-sm)', padding: 'var(--space-3)' }}>
            <i className="fas fa-circle-exclamation" style={{ marginRight: 8 }} />
            {error}
          </div>
        )}

        {/* Publication Summary Card */}
        <div
          style={{
            padding: 'var(--space-4)',
            background: 'var(--bg-hover)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)',
          }}
        >
          <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.04em', marginBottom: 4 }}>
            Published Paper
          </div>
          <h4 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-base)', color: 'var(--text-primary)', lineHeight: 1.4 }}>
            {publication.title}
          </h4>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
            {publication.journal_name && (
              <div>
                <strong>Journal:</strong> {publication.journal_name}
              </div>
            )}
            {publication.publication_year && (
              <div>
                <strong>Year:</strong> {publication.publication_year}
              </div>
            )}
            <div>
              <strong>Indexing:</strong>{' '}
              {indexList.map(t => PUBLICATION_INDEX_TYPES[t] || t).join(', ') || 'Non-indexed'}
            </div>
          </div>
        </div>

        {/* Guidance Box */}
        <div
          style={{
            padding: 'var(--space-3) var(--space-4)',
            borderRadius: 'var(--radius-md)',
            background: 'rgba(37, 99, 235, 0.08)',
            border: '1px solid rgba(37, 99, 235, 0.2)',
            fontSize: 'var(--text-xs)',
            color: 'var(--text-primary)',
            lineHeight: 1.5,
          }}
        >
          <i className="fas fa-info-circle" style={{ color: '#2563EB', marginRight: 6 }} />
          <strong>RMEO Certification Workflow:</strong> Once submitted, RMEO administrators will verify this paper against institutional records, generate the official Computer-Generated Certificate with unique verification ID, and sign it (Director &amp; Head of Research). You will receive a notification when it is <strong>Ready for Pickup</strong> at RMEO, and you can instantly <strong>View / Print the PDF</strong> online.
        </div>

        {/* Purpose */}
        <div className="form-group">
          <label className="form-label" htmlFor="cert-purpose">
            Purpose of Certification <span style={{ color: 'var(--color-danger)' }}>*</span>
          </label>
          <select
            id="cert-purpose"
            className="form-control"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            disabled={loading}
          >
            {PURPOSE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {purpose === 'other' && (
          <div className="form-group">
            <label className="form-label" htmlFor="cert-custom-purpose">
              Specify Purpose <span style={{ color: 'var(--color-danger)' }}>*</span>
            </label>
            <input
              id="cert-custom-purpose"
              type="text"
              className="form-control"
              placeholder="e.g. SUC Leveling, DOST Scholarship Completion"
              value={customPurpose}
              onChange={(e) => setCustomPurpose(e.target.value)}
              disabled={loading}
              maxLength={255}
              required
            />
          </div>
        )}

        {/* Additional Remarks */}
        <div className="form-group">
          <label className="form-label" htmlFor="cert-remarks">
            Remarks or Special Instructions (Optional)
          </label>
          <textarea
            id="cert-remarks"
            className="form-control"
            rows={2}
            placeholder="Any specific note for the RMEO staff or urgent timeline..."
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            disabled={loading}
            maxLength={500}
          />
        </div>
      </form>
    </Modal>
  );
}
