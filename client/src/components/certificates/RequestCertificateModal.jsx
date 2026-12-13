import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import { certificatesApi } from '../../api/certificatesApi';
import { useToast } from '../ui/Toast.jsx';
import { parseIndexTypes, PUBLICATION_INDEX_TYPES } from '../../utils/constants.js';
import { certificateTypeOf, IP_STAGE_LABELS, IP_TYPE_LABELS } from './certificateTypes.js';

const PURPOSE_OPTIONS = [
  { value: 'nbc_461_promotion', label: 'NBC 461 / Faculty Promotion & Ranking' },
  { value: 'ipcr', label: 'Individual Performance Commitment and Review (IPCR)' },
  { value: 'university_accreditation', label: 'University Accreditation & Quality Assurance (AACCUP/CHED)' },
  { value: 'grant_funding_requirement', label: 'Research Grant / External Funding Requirement' },
  { value: 'personal_academic_file', label: 'Personal Academic & Research Portfolio' },
  { value: 'other', label: 'Other Institutional Requirement' },
];

const EMPTY_WORK = { title: '', venue_or_outlet: '', event_date: '', description: '' };

/** The facts about the chosen record worth confirming before submitting. */
function recordFacts(type, record) {
  switch (type) {
    case 'published':
      return [
        record.journal_name && ['Journal', record.journal_name],
        record.publication_year && ['Year', record.publication_year],
        ['Indexing', parseIndexTypes(record.index_type).map(t => PUBLICATION_INDEX_TYPES[t] || t).join(', ') || 'Non-indexed'],
      ];
    case 'completed':
    case 'ongoing':
      return [
        record.cycle_year && ['Cycle', record.cycle_year],
        record.status && ['Status', record.status.replace(/_/g, ' ')],
      ];
    case 'ip_products':
      return [
        record.ip_type && ['IP Type', IP_TYPE_LABELS[record.ip_type] || record.ip_type],
        record.stage && ['Stage', IP_STAGE_LABELS[record.stage] || record.stage],
        record.ip_registration_no && ['Registration No.', record.ip_registration_no],
      ];
    case 'cw':
      return [
        record.venue_or_outlet && ['Venue', record.venue_or_outlet],
        record.event_date && ['Date', String(record.event_date).slice(0, 10)],
      ];
    default:
      return [];
  }
}

/**
 * Step two of a request: purpose and remarks for the record already chosen.
 *
 * `subject` is the record being certified, of the kind `certificateType` names.
 * `publication` is the older name for a Published subject, still passed by the
 * publications list. A Creative Work request may have no subject at all, in
 * which case the work is described here and recorded along with the request.
 */
export default function RequestCertificateModal({
  open,
  onClose,
  certificateType = 'published',
  subject,
  publication,
  onSuccess,
}) {
  const toast = useToast();
  const record = subject ?? publication ?? null;
  const type = certificateTypeOf(certificateType);
  const isNewCreativeWork = type.key === 'cw' && !record;

  const [purpose, setPurpose] = useState('nbc_461_promotion');
  const [customPurpose, setCustomPurpose] = useState('');
  const [remarks, setRemarks] = useState('');
  const [work, setWork] = useState(EMPTY_WORK);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // The modal stays mounted between records, so clear the previous request's
  // answers when it opens on a new one.
  useEffect(() => {
    if (!open) return;
    setPurpose('nbc_461_promotion');
    setCustomPurpose('');
    setRemarks('');
    setWork(EMPTY_WORK);
    setError('');
  }, [open, type.key, record?.id]);

  if (!record && !isNewCreativeWork) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isNewCreativeWork && !work.title.trim()) {
      setError('Give the title of the creative work.');
      return;
    }

    setLoading(true);
    try {
      const selectedPurpose = purpose === 'other' ? (customPurpose.trim() || 'Other Requirement') : purpose;
      const res = await certificatesApi.request({
        certificate_type: type.key,
        source_id: record?.id,
        creative_work: isNewCreativeWork
          ? { ...work, title: work.title.trim(), event_date: work.event_date || null }
          : undefined,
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

  const setWorkField = (field) => (e) => setWork((prev) => ({ ...prev, [field]: e.target.value }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Request ${type.label} Certificate`}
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

        {record ? (
          /* Summary of the record being certified */
          <div
            style={{
              padding: 'var(--space-4)',
              background: 'var(--bg-hover)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.04em', marginBottom: 4 }}>
              <i className={`fas ${type.icon}`} style={{ marginRight: 6 }} />
              {type.recordNoun}
            </div>
            <h4 style={{ margin: '0 0 var(--space-2)', fontSize: 'var(--text-base)', color: 'var(--text-primary)', lineHeight: 1.4 }}>
              {record.title}
            </h4>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
              {recordFacts(type.key, record).filter(Boolean).map(([label, value]) => (
                <div key={label}>
                  <strong>{label}:</strong> {value}
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* A creative work not yet on record, described here */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="cw-title">
                Title of the Creative Work <span style={{ color: 'var(--color-danger)' }}>*</span>
              </label>
              <input
                id="cw-title"
                type="text"
                className="form-control"
                value={work.title}
                onChange={setWorkField('title')}
                maxLength={300}
                disabled={loading}
                required
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 'var(--space-3)' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="cw-venue">Venue / Exhibit / Outlet</label>
                <input
                  id="cw-venue"
                  type="text"
                  className="form-control"
                  value={work.venue_or_outlet}
                  onChange={setWorkField('venue_or_outlet')}
                  placeholder="e.g. EVSU Gallery, Tacloban City"
                  maxLength={200}
                  disabled={loading}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="cw-date">Date Exhibited / Performed / Published</label>
                <input
                  id="cw-date"
                  type="date"
                  className="form-control"
                  value={work.event_date}
                  onChange={setWorkField('event_date')}
                  disabled={loading}
                />
              </div>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="cw-description">Short Description</label>
              <textarea
                id="cw-description"
                className="form-control"
                rows={2}
                value={work.description}
                onChange={setWorkField('description')}
                maxLength={1000}
                disabled={loading}
              />
            </div>
          </div>
        )}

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
          <strong>RMEO Certification Workflow:</strong> Once submitted, RMEO administrators will verify this {type.recordNoun} against institutional records, generate the official {type.label} certificate with a unique verification ID, and sign it (Director &amp; Head of Research). You will receive a notification when it is <strong>Ready for Pickup</strong> at RMEO, and you can <strong>view and print it</strong> online.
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
