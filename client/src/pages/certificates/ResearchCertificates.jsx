import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { certificatesApi } from '../../api/certificatesApi';
import { publicationsApi } from '../../api/publicationsApi';
import { proposalsApi } from '../../api/proposalsApi';
import { techTransferApi } from '../../api/techTransferApi';
import { disseminationApi } from '../../api/disseminationApi';
import {
  CERTIFICATE_TYPES,
  certificateTypeOf,
  IP_CERTIFIABLE_STATUSES,
  IP_STAGE_LABELS,
  IP_TYPE_LABELS,
} from '../../components/certificates/certificateTypes.js';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatDate, humanize } from '../../utils/helpers.js';
import { parseIndexTypes, PUBLICATION_INDEX_TYPES } from '../../utils/constants.js';
import CertificateViewModal from '../../components/certificates/CertificateViewModal.jsx';
import CertificateSettingsModal from '../../components/certificates/CertificateSettingsModal.jsx';
import RequestCertificateModal from '../../components/certificates/RequestCertificateModal.jsx';
import Modal from '../../components/ui/Modal.jsx';
import LoadError from '../../components/ui/LoadError.jsx';

const STATUS_TABS = [
  { key: 'all', label: 'All Requests' },
  { key: 'pending', label: 'Pending Approval', icon: 'fa-clock' },
  { key: 'ready_for_pickup', label: 'Ready for Pickup', icon: 'fa-building-circle-check' },
  { key: 'rejected', label: 'Declined', icon: 'fa-times-circle' },
];

/** The requester's own records a certificate of each type can be issued for. */
const CERTIFIABLE_RECORDS = {
  published:   () => publicationsApi.list({ per_page: 100 }),
  completed:   () => proposalsApi.list({ status: 'completed', per_page: 100 }),
  ongoing:     () => proposalsApi.list({ status: 'ongoing', per_page: 100 }),
  ip_products: () => techTransferApi.list({ per_page: 100 }),
  cw:          () => disseminationApi.list({ type: 'creative_work', per_page: 100 }),
};

function loadCertifiableRecords(type) {
  return CERTIFIABLE_RECORDS[type]().then((res) => {
    const rows = res.data?.data || [];
    // A technology transfer case with no IP filed yet has nothing to certify.
    return type === 'ip_products' ? rows.filter((t) => IP_CERTIFIABLE_STATUSES.includes(t.ip_status)) : rows;
  });
}

const NO_RECORDS = {
  published: 'No published papers on record yet. Add one under Plans → Publication first.',
  completed: 'None of your research projects is marked completed yet.',
  ongoing: 'None of your research projects is on-going right now.',
  ip_products: 'No IP filing on record. Set the IP status to "Filed" or "Registered/Granted" under Technology Transfer first.',
  cw: 'No creative works on record yet. Describe one above to request its certificate.',
};

const shortDate = (value) => (value ? formatDate(value) : '');

/** One line of facts identifying a record in the picker. */
function recordMeta(type, r) {
  switch (type) {
    case 'published':
      return [
        r.journal_name,
        r.publication_year,
        parseIndexTypes(r.index_type).map((t) => PUBLICATION_INDEX_TYPES[t] || t).join(', ') || 'Non-indexed',
      ];
    case 'completed':
    case 'ongoing':
      return [r.reference_code, r.cycle_year && `Cycle ${r.cycle_year}`, r.end_date && `Ends ${shortDate(r.end_date)}`];
    case 'ip_products':
      return [IP_TYPE_LABELS[r.ip_type] || r.ip_type, IP_STAGE_LABELS[r.ip_status] || r.ip_status, r.ip_registration_no];
    case 'cw':
      return [r.venue_or_outlet, shortDate(r.event_date)];
    default:
      return [];
  }
}

/** What the Details column shows for a certificate that is not for a publication. */
function certificateDetail(cert) {
  switch (cert.certificate_type) {
    case 'completed':
    case 'ongoing':
      return [cert.funding_source, cert.proposal_cycle_year && `Cycle ${cert.proposal_cycle_year}`];
    case 'ip_products':
      return [IP_TYPE_LABELS[cert.ip_type] || cert.ip_type, IP_STAGE_LABELS[cert.ip_stage] || cert.ip_stage, cert.ip_registration_no];
    case 'cw':
      return [cert.creative_work_venue, shortDate(cert.creative_work_date)];
    default:
      return [];
  }
}

export default function ResearchCertificates() {
  const { user } = useAuth();
  const toast = useToast();
  const isManager = ['admin', 'coordinator', 'director', 'staff'].includes(user?.role);
  const isAdmin = user?.role === 'admin' || user?.role === 'coordinator';

  const [activeTab, setActiveTab] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Fetch certificates
  const queryParam = useMemo(() => {
    const params = new URLSearchParams();
    params.set('page', page);
    params.set('per_page', 50);
    if (activeTab !== 'all') params.set('status', activeTab);
    if (typeFilter !== 'all') params.set('certificate_type', typeFilter);
    if (search.trim()) params.set('search', search.trim());
    return params.toString();
  }, [page, activeTab, typeFilter, search]);

  const { data: certResponse, loading, error: certError, refetch } = useFetch(`/certificates?${queryParam}`);
  const certificates = certResponse?.data || [];
  const meta = certResponse?.meta || {};

  // Modals state
  const [viewCert, setViewCert] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rejectModalCert, setRejectModalCert] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [deleteModalCert, setDeleteModalCert] = useState(null);

  // Mirrors canDeleteCertificate (server/domain/certificate.js); the server decides.
  const canDelete = (cert) => {
    if (isAdmin) return cert.status === 'pending' || cert.status === 'rejected';
    const isOwner = (user?.instructor_id && cert.faculty_id === user.instructor_id)
      || cert.requested_by_user_id === user?.id;
    return isOwner && cert.status === 'pending';
  };

  // Approve dialog state
  const [approveModalCert, setApproveModalCert] = useState(null);
  const [pickupNote, setPickupNote] = useState('');

  /* ── Requesting a certificate ──────────────────────────────────────────
     A certificate is issued against one record, and the kind of record depends
     on the certificate type: a publication, a completed or on-going research
     project, an IP product (technology transfer case) or a creative work. The
     request starts by choosing the type, then one of the requester's own
     records of that kind, which each list endpoint scopes to their account.

     Requesting is for faculty only. The service would also accept an admin or
     coordinator raising one on a faculty member's behalf, but they are the
     accounts that approve and decline on this page — filing here would let the
     same person approve their own request — so the button is not offered to
     them. */
  const canRequest = Boolean(user?.instructor_id) && !isManager;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerType, setPickerType] = useState(null);
  const [records, setRecords] = useState([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [recordsError, setRecordsError] = useState('');
  const [recordSearch, setRecordSearch] = useState('');
  const [certRequest, setCertRequest] = useState(null); // { type, subject } — subject null for a new creative work

  useEffect(() => {
    if (!pickerOpen || !pickerType) return undefined;
    let cancelled = false;
    setRecords([]);
    setRecordsLoading(true);
    setRecordsError('');
    loadCertifiableRecords(pickerType)
      .then((rows) => { if (!cancelled) setRecords(rows); })
      .catch((e) => { if (!cancelled) setRecordsError(e.response?.data?.error || 'Failed to load your records.'); })
      .finally(() => { if (!cancelled) setRecordsLoading(false); });
    return () => { cancelled = true; };
  }, [pickerOpen, pickerType]);

  const pickableRecords = useMemo(() => {
    const term = recordSearch.trim().toLowerCase();
    if (!term) return records;
    return records.filter((r) => [r.title, r.journal_name, r.venue_or_outlet]
      .some((v) => (v || '').toLowerCase().includes(term)));
  }, [records, recordSearch]);

  const choosePickerType = (type) => {
    setRecordSearch('');
    setPickerType(type);
  };

  const pickRecord = (subject) => {
    setPickerOpen(false);
    setCertRequest({ type: pickerType, subject });
  };

  const pickerTypeInfo = pickerType ? certificateTypeOf(pickerType) : null;

  // Counters
  const pendingCount = certificates.filter(c => c.status === 'pending').length;
  const readyCount = certificates.filter(c => c.status === 'ready_for_pickup').length;

  const handleOpenApprove = (cert) => {
    setApproveModalCert(cert);
    setPickupNote(cert.pickup_location || 'Research, Monitoring and Evaluation Office (RMEO), Admin Bldg., EVSU Main Campus');
  };

  const handleApproveConfirm = async () => {
    if (!approveModalCert) return;
    setActionLoading(true);
    try {
      await certificatesApi.approve(approveModalCert.id, {
        pickupLocation: pickupNote,
        adminNotes: 'Approved and official computer-generated certificate generated by RMEO.',
      });
      toast.success(`Certificate ${approveModalCert.certificate_id} approved! Marked ready for pickup and faculty notified.`);
      setApproveModalCert(null);
      refetch();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to approve certificate.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectModalCert || !rejectReason.trim()) return;
    setActionLoading(true);
    try {
      await certificatesApi.reject(rejectModalCert.id, {
        reason: rejectReason.trim(),
      });
      toast.info(`Certificate request declined. Faculty notified with explanation.`);
      setRejectModalCert(null);
      setRejectReason('');
      refetch();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to decline certificate.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModalCert) return;
    setActionLoading(true);
    try {
      await certificatesApi.remove(deleteModalCert.id);
      toast.success(`Certificate request ${deleteModalCert.certificate_id} deleted.`);
      setDeleteModalCert(null);
      refetch();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete certificate request.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="content">
      {/* Header Section */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-6)', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--text-primary)', margin: 0 }}>
              Research Certifications
            </h1>

          </div>

        </div>

        {/* The single entry point for a new request. Replaces the per-row
            buttons the faculty profile used to carry — the paper is chosen
            inside the picker instead. */}
        {canRequest && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => { setPickerType(null); setRecordSearch(''); setPickerOpen(true); }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <i className="fas fa-certificate" />
            Request Certificate
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setSettingsOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <i className="fas fa-sliders" />
            Certificate Settings &amp; Template
          </button>
        )}
      </div>

      {/* Metrics Banner */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div className="card" style={{ padding: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(217, 119, 6, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#D97706', fontSize: '1.2rem' }}>
            <i className="fas fa-clock" />
          </div>
          <div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
              {pendingCount}
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginTop: 4 }}>
              Pending Approval
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(22, 163, 74, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16A34A', fontSize: '1.2rem' }}>
            <i className="fas fa-building-circle-check" />
          </div>
          <div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
              {readyCount}
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginTop: 4 }}>
              Ready for Pickup
            </div>
          </div>
        </div>

        <div className="card" style={{ padding: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(37, 99, 235, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563EB', fontSize: '1.2rem' }}>
            <i className="fas fa-certificate" />
          </div>
          <div>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>
              {certificates.length}
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginTop: 4 }}>
              Total Processed
            </div>
          </div>
        </div>
      </div>

      {/* Main Card Shell */}
      <div className="card" style={{ padding: 'var(--space-6)' }}>
        {/* Controls: Search & Tabs */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 'var(--space-4)',
            marginBottom: 'var(--space-4)',
          }}
        >
          {/* Status Tabs */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            {STATUS_TABS.map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  className={`btn btn--sm ${active ? 'btn--primary' : 'btn--ghost'}`}
                  onClick={() => { setActiveTab(t.key); setPage(1); }}
                  style={{
                    borderRadius: 'var(--radius-full)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                  }}
                >
                  {t.icon && <i className={`fas ${t.icon}`} style={{ marginRight: 6 }} />}
                  {t.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'center', gap: 'var(--space-2)', minWidth: 0 }}>
          {/* Certificate Type Filter */}
          <select
            className="form-input form-input--sm"
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            aria-label="Filter by certificate type"
            style={{ width: 'auto', flexShrink: 0, borderRadius: 'var(--radius-md)' }}
          >
            <option value="all">All certificate types</option>
            {CERTIFICATE_TYPES.map((t) => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>

          {/* Search Box */}
          <div style={{ position: 'relative', flex: '1 1 300px', minWidth: 0, maxWidth: 300 }}>
            <i className="fas fa-search" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.8rem' }} />
            <input
              type="text"
              className="form-input form-input--sm"
              placeholder="Search by ID, title, or author..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              style={{ paddingLeft: 32, width: '100%', borderRadius: 'var(--radius-md)' }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <i className="fas fa-times" />
              </button>
            )}
          </div>
          </div>
        </div>

        {/* Certificate Requests Table */}
        {loading ? (
          <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
            <div className="spinner spinner--md" style={{ margin: '0 auto var(--space-3)' }} />
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>Loading certificates...</div>
          </div>
        ) : certError ? (
          <LoadError message={certError} onRetry={refetch} />
        ) : certificates.length === 0 ? (
          <div
            style={{
              padding: 'var(--space-8) var(--space-4)',
              textAlign: 'center',
              background: 'var(--bg-body)',
              borderRadius: 'var(--radius-lg)',
              border: '1px dashed var(--border-color)',
            }}
          >
            <i className="fas fa-certificate" style={{ fontSize: '2.5rem', color: 'var(--text-muted)', opacity: 0.4, marginBottom: 'var(--space-3)', display: 'block' }} />
            <h3 style={{ fontSize: 'var(--text-base)', color: 'var(--text-primary)', margin: '0 0 var(--space-1)' }}>
              No Certificate Requests Found
            </h3>
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', margin: 0 }}>
              {search ? 'Try adjusting your search filters.' : 'When faculty submit research certificate requests, they will appear here for review and generation.'}
            </p>
          </div>
        ) : (
          <div className="table-scroll" style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
            <table className="table" style={{ margin: 0 }}>
              <thead style={{ background: 'var(--bg-body)' }}>
                <tr>
                  <th style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Certificate ID</th>
                  <th style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Faculty Proponent</th>
                  <th style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Research Output</th>
                  <th style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Details</th>
                  <th style={{ fontSize: '0.75rem', textTransform: 'uppercase' }}>Status &amp; Notice</th>
                  <th style={{ fontSize: '0.75rem', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {certificates.map((cert) => {
                  const author = [cert.faculty_first_name, cert.faculty_last_name].filter(Boolean).join(' ');
                  const indexList = parseIndexTypes(cert.index_type);
                  const certType = certificateTypeOf(cert.certificate_type);

                  return (
                    <tr key={cert.id}>
                      {/* ID */}
                      <td style={{ whiteSpace: 'nowrap', fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-primary)' }}>
                        <i className="fas fa-certificate" style={{ marginRight: 6 }} />
                        {cert.certificate_id}
                      </td>

                      {/* Faculty */}
                      <td style={{ minWidth: 160 }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {author || 'Faculty Member'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {cert.department_name || 'Academic Dept'}
                        </div>
                      </td>

                      {/* Certificate Type & Title */}
                      <td style={{ minWidth: 240 }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: 2 }}>
                          <i className={`fas ${certType.icon}`} style={{ marginRight: 4 }} />
                          {certType.label}
                        </div>
                        <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                          {cert.subject_title || cert.publication_title}
                        </div>
                        {cert.purpose && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>
                            <strong>Purpose:</strong> {cert.purpose.replace(/_/g, ' ')}
                          </div>
                        )}
                      </td>

                      {/* Details: journal & indexing for a paper, the record's own facts otherwise */}
                      <td style={{ minWidth: 160 }}>
                        {certType.key !== 'published' ? (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                            {certificateDetail(cert).filter(Boolean).join(' · ') || '—'}
                          </div>
                        ) : (
                        <>
                        <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {cert.journal_name || cert.publisher || '—'}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                          {indexList.map(t => (
                            <span
                              key={t}
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: t.toLowerCase().includes('scopus') ? 'rgba(217, 119, 6, 0.12)' : 'var(--bg-hover)',
                                color: t.toLowerCase().includes('scopus') ? '#B45309' : 'var(--text-secondary)',
                              }}
                            >
                              {PUBLICATION_INDEX_TYPES[t] || t}
                            </span>
                          ))}
                        </div>
                        </>
                        )}
                      </td>

                      {/* Status */}
                      <td>
                        {cert.status === 'ready_for_pickup' ? (
                          <div>
                            <span className="badge badge--approved" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <i className="fas fa-building-circle-check" />
                              Ready for Pickup
                            </span>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                              RMEO Pickup Notified
                            </div>
                          </div>
                        ) : cert.status === 'pending' ? (
                          <span className="badge badge--pending" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <i className="fas fa-clock" />
                            Pending RMEO Approval
                          </span>
                        ) : cert.status === 'rejected' ? (
                          <div>
                            <span className="badge badge--danger" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <i className="fas fa-times-circle" />
                              Declined
                            </span>
                            {cert.rejection_reason && (
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-danger)', marginTop: 2 }}>
                                {cert.rejection_reason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="badge badge--info">{humanize(cert.status)}</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                          {/* View / Print PDF */}
                          <button
                            type="button"
                            className="btn btn--sm btn--secondary"
                            onClick={() => setViewCert(cert)}
                            title="View and Print Certificate"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.75rem' }}
                          >
                            <i className="fas fa-file-pdf" style={{ color: 'var(--color-primary)' }} />
                            View PDF
                          </button>

                          {/* Approve Action */}
                          {isManager && cert.status === 'pending' && (
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={() => handleOpenApprove(cert)}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.75rem' }}
                            >
                              <i className="fas fa-check" />
                              Approve &amp; Generate
                            </button>
                          )}

                          {/* Mark Ready Action */}
                          {isManager && cert.status === 'approved' && (
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={() => handleOpenApprove(cert)}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.75rem' }}
                            >
                              <i className="fas fa-building-circle-check" />
                              Mark Ready
                            </button>
                          )}

                          {/* Reject Action */}
                          {isManager && cert.status === 'pending' && (
                            <button
                              type="button"
                              className="btn btn--sm btn--ghost"
                              onClick={() => { setRejectModalCert(cert); setRejectReason(''); }}
                              style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}
                              title="Decline request"
                            >
                              <i className="fas fa-times" />
                              Decline
                            </button>
                          )}

                          {/* Delete Action — pending/declined requests only */}
                          {canDelete(cert) && (
                            <button
                              type="button"
                              className="btn btn--sm btn--ghost"
                              onClick={() => setDeleteModalCert(cert)}
                              style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}
                              title={isAdmin ? 'Delete request' : 'Withdraw request'}
                            >
                              <i className="fas fa-trash-alt" />
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── View & Print Certificate Modal ── */}
      <CertificateViewModal
        open={!!viewCert}
        onClose={() => setViewCert(null)}
        certificate={viewCert}
      />

      {/* ── Settings & Template Customization Modal ── */}
      <CertificateSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onUpdated={refetch}
      />

      {/* ── Approve & Mark Ready Dialog ── */}
      <Modal
        open={!!approveModalCert}
        onClose={() => setApproveModalCert(null)}
        title="Approve & Generate Research Certificate"
        size="md"
        footer={(
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setApproveModalCert(null)}
              disabled={actionLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleApproveConfirm}
              disabled={actionLoading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {actionLoading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-check" />}
              Generate &amp; Mark Ready for Pickup
            </button>
          </div>
        )}
      >
        {approveModalCert && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', lineHeight: 1.5 }}>
              You are approving the research certificate for:
              <div style={{ fontWeight: 700, margin: '6px 0', color: 'var(--color-primary)' }}>
                &ldquo;{approveModalCert.subject_title || approveModalCert.publication_title}&rdquo;
              </div>
              authored by <strong>{approveModalCert.faculty_first_name} {approveModalCert.faculty_last_name}</strong>.
            </div>

            <div className="alert alert--info" style={{ fontSize: 'var(--text-xs)', lineHeight: 1.5 }}>
              <i className="fas fa-bell" style={{ marginRight: 6 }} />
              Approving will assign the unique certificate ID <strong>{approveModalCert.certificate_id}</strong>, record official signatures (Director &amp; Head of Research), and dispatch an automated notification informing the faculty member that the certificate is <strong>Ready for Pickup at RMEO</strong> and available to view/print as PDF.
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="pickup-location-input">
                Pickup Location Instructions
              </label>
              <input
                id="pickup-location-input"
                type="text"
                className="form-control"
                value={pickupNote}
                onChange={(e) => setPickupNote(e.target.value)}
                placeholder="e.g. RMEO Office, Admin Building, Main Campus"
              />
            </div>
          </div>
        )}
      </Modal>

      {/* ── Delete Dialog ── */}
      <Modal
        open={!!deleteModalCert}
        onClose={() => setDeleteModalCert(null)}
        title="Delete Certificate Request"
        size="sm"
        footer={(
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setDeleteModalCert(null)}
              disabled={actionLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={handleDeleteConfirm}
              disabled={actionLoading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {actionLoading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-trash-alt" />}
              Delete Request
            </button>
          </div>
        )}
      >
        {deleteModalCert && (
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', lineHeight: 1.5 }}>
            Delete certificate request <strong>{deleteModalCert.certificate_id}</strong> for
            <div style={{ fontWeight: 700, margin: '6px 0', color: 'var(--color-primary)' }}>
              &ldquo;{deleteModalCert.subject_title || deleteModalCert.publication_title}&rdquo;?
            </div>
            It will be removed from the list, and a new request can be submitted for this record.
          </div>
        )}
      </Modal>

      {/* ── Decline / Reject Dialog ── */}
      <Modal
        open={!!rejectModalCert}
        onClose={() => setRejectModalCert(null)}
        title="Decline Certificate Request"
        size="md"
        footer={(
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setRejectModalCert(null)}
              disabled={actionLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={handleRejectConfirm}
              disabled={actionLoading || !rejectReason.trim()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {actionLoading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-times" />}
              Decline Request
            </button>
          </div>
        )}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', margin: 0 }}>
            Please state the reason why this certification request cannot be approved (e.g. publication verification pending, incomplete indexing proof):
          </p>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">
              Decline Explanation <span style={{ color: 'var(--color-danger)' }}>*</span>
            </label>
            <textarea
              className="form-control"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Provide a clear explanation for the faculty member..."
              required
            />
          </div>
        </div>
      </Modal>

      {/* ── Choose the certificate type, then the record to certify ──
           Step one of a request: nothing can be submitted until the type and
           the requester's own record of that kind are chosen. */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={pickerTypeInfo
          ? `Request ${pickerTypeInfo.label} Certificate — Choose Your ${pickerTypeInfo.recordNoun}`
          : 'Request Certificate — Choose a Certificate Type'}
        size="lg"
        footer={(
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
            {pickerTypeInfo ? (
              <button type="button" className="btn btn--ghost" onClick={() => setPickerType(null)}>
                <i className="fas fa-arrow-left" style={{ marginRight: 6 }} />
                Certificate types
              </button>
            ) : <span />}
            <button type="button" className="btn btn--secondary" onClick={() => setPickerOpen(false)}>
              Cancel
            </button>
          </div>
        )}
      >
        {!pickerTypeInfo ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 'var(--space-3)' }}>
            {CERTIFICATE_TYPES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => choosePickerType(t.key)}
                style={{
                  textAlign: 'left',
                  padding: 'var(--space-4)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-card)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: 'var(--text-primary)', fontSize: 'var(--text-sm)' }}>
                  <i className={`fas ${t.icon}`} style={{ color: 'var(--color-primary)' }} />
                  {t.label}
                </div>
                <div style={{ marginTop: 4, fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                  {t.description}
                </div>
              </button>
            ))}
          </div>
        ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {recordsError && (
            <div className="alert alert--danger" style={{ fontSize: 'var(--text-sm)', padding: 'var(--space-3)' }}>
              <i className="fas fa-circle-exclamation" style={{ marginRight: 8 }} />
              {recordsError}
            </div>
          )}

          {pickerType === 'cw' && (
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => pickRecord(null)}
              style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <i className="fas fa-plus" />
              Describe a creative work not yet on record
            </button>
          )}

          <div style={{ position: 'relative' }}>
            <i className="fas fa-search" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '0.8rem' }} />
            <input
              type="text"
              className="form-input form-input--sm"
              placeholder="Filter by title..."
              value={recordSearch}
              onChange={(e) => setRecordSearch(e.target.value)}
              style={{ paddingLeft: 32, width: '100%', borderRadius: 'var(--radius-md)' }}
            />
          </div>

          {recordsLoading ? (
            <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
              <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
            </div>
          ) : pickableRecords.length === 0 ? (
            <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
              <i className={`fas ${pickerTypeInfo.icon}`} style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.35 }} />
              {records.length === 0 ? NO_RECORDS[pickerType] : 'Nothing matches that filter.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', maxHeight: '50vh', overflowY: 'auto' }}>
              {pickableRecords.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => pickRecord(record)}
                  style={{
                    textAlign: 'left',
                    padding: 'var(--space-3) var(--space-4)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-card)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: 'var(--text-sm)', lineHeight: 1.4 }}>
                    {record.title}
                  </div>
                  <div style={{ marginTop: 4, fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
                    {recordMeta(pickerType, record).filter(Boolean).map((fact, i) => <span key={i}>{fact}</span>)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
        )}
      </Modal>

      {/* Step two: purpose and remarks for the record just chosen. A record that
          already has an active request of the same type is refused by the API
          with a 409 naming the existing certificate. */}
      <RequestCertificateModal
        open={!!certRequest}
        onClose={() => setCertRequest(null)}
        certificateType={certRequest?.type}
        subject={certRequest?.subject}
        onSuccess={() => refetch()}
      />
    </div>
  );
}
