import { useState, useEffect, useMemo } from 'react';
import { reviewsApi } from '../../api/reviewsApi';
import Modal from '../ui/Modal.jsx';
import { getInitials, avatarColor } from '../../utils/helpers.js';
import { ROLE_LABELS } from '../../utils/constants.js';

/** One reason chip on a reviewer row. */
function Flag({ icon, tone, children }) {
  return (
    <span style={{
      fontSize: 'var(--text-xs)', fontWeight: 600, color: `var(--color-${tone})`,
      whiteSpace: 'nowrap', flexShrink: 0,
    }}>
      {icon && <i className={`fas ${icon}`} style={{ marginRight: 4 }} />}{children}
    </span>
  );
}

/**
 * AssignPanelModal
 * Seats a review panel for one proposal.
 *
 * Three judgements are shown differently on purpose:
 *
 * - A *hard* conflict — the proponent, or a listed author — is one the system
 *   can prove, so the row is disabled and the server refuses it anyway.
 * - Panel track is also hard: the submission is already on the In-House or
 *   Hearing track (its submission type decides, not the chair), and a reviewer
 *   who is not cleared for that track cannot be seated on it.
 * - Cluster match and same-department are only flags. On a small campus a
 *   panel often cannot be staffed from inside one cluster or outside one
 *   department, and that judgement belongs to the chair, not the software.
 *
 * Props:
 *   open, onClose
 *   proposal    – { id, title }
 *   onAssigned  – called after a successful assignment
 */
export default function AssignPanelModal({ open, onClose, proposal, onAssigned }) {
  const [pool, setPool] = useState([]);
  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !proposal?.id) return;
    setLoading(true);
    setError('');
    setSelected(new Set());
    setSearch('');
    reviewsApi.eligibleReviewers(proposal.id)
      .then(r => { setPool(r.data.reviewers || []); setContext(r.data); })
      .catch(e => setError(e.response?.data?.error || 'Could not load the reviewer pool.'))
      .finally(() => setLoading(false));
  }, [open, proposal?.id]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter(r =>
      r.name?.toLowerCase().includes(q) ||
      r.email?.toLowerCase().includes(q) ||
      r.department?.toLowerCase().includes(q) ||
      r.panel_clusters?.some(c => c.toLowerCase().includes(q))
    );
  }, [pool, search]);

  const toggle = (id) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const handleAssign = async () => {
    setSaving(true);
    setError('');
    try {
      await reviewsApi.seatPanel(proposal.id, [...selected], dueDate || null);
      onAssigned?.();
      onClose();
    } catch (e) {
      setError(e.response?.data?.error || 'Could not seat the panel.');
    } finally { setSaving(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign Review Panel"
      footer={<>
        <button className="btn btn--ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn--primary" onClick={handleAssign} disabled={saving || selected.size === 0}>
          {saving
            ? <><i className="fas fa-spinner fa-spin" /> Assigning…</>
            : <><i className="fas fa-user-plus" /> Assign {selected.size || ''}</>}
        </button>
      </>}
    >
      {proposal && (
        <p style={{
          marginBottom: 'var(--space-4)', padding: 'var(--space-3)',
          background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)',
          fontSize: 'var(--text-sm)', color: 'var(--text-secondary)',
        }}>
          <strong>{proposal.title}</strong>
          {context?.track_label && (
            <span style={{ display: 'block', marginTop: 'var(--space-2)', fontSize: 'var(--text-xs)' }}>
              <i className="fas fa-scale-balanced" style={{ marginRight: 5 }} />
              {context.track_label} panel
              {context.cluster
                ? <> · {context.cluster}</>
                : <> · <em>no cluster recorded on this submission</em></>}
            </span>
          )}
        </p>
      )}

      {error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-3)' }}>{error}</div>}

      <div className="form-group">
        <label className="form-label">Review due date</label>
        <input
          type="date"
          className="form-input"
          value={dueDate}
          onChange={e => setDueDate(e.target.value)}
          style={{ width: '100%' }}
        />
        <span className="form-hint">Shared by everyone seated now. Reviewers are reminded 2 days before, and again once overdue.</span>
      </div>

      <div style={{ position: 'relative', marginBottom: 'var(--space-3)' }}>
        <i className="fas fa-search" style={{
          position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
          color: 'var(--text-muted)', fontSize: 'var(--text-sm)',
        }} />
        <input
          type="text"
          className="form-input"
          placeholder="Search reviewers…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ paddingLeft: 36, width: '100%' }}
        />
      </div>

      {loading ? (
        <div className="spinner" style={{ margin: '24px auto' }} />
      ) : visible.length === 0 ? (
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', textAlign: 'center', padding: 'var(--space-5)' }}>
          No eligible reviewers match.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', maxHeight: '22rem', overflowY: 'auto' }}>
          {visible.map(r => {
            const blocked = r.conflict || r.already_assigned || !r.track_eligible;
            const checked = selected.has(r.id);
            return (
              <label
                key={r.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                  padding: 'var(--space-3)', borderRadius: 'var(--radius-md)',
                  border: `1px solid ${checked ? 'var(--color-primary)' : 'var(--border-color)'}`,
                  background: checked ? 'var(--color-primary-light)' : 'var(--bg-card)',
                  cursor: blocked ? 'not-allowed' : 'pointer',
                  opacity: blocked ? 0.55 : 1,
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={blocked}
                  onChange={() => toggle(r.id)}
                  style={{ flexShrink: 0 }}
                />
                {r.photo ? (
                  <img
                    src={`/uploads/photos/${r.photo}`}
                    alt=""
                    style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : (
                  <span style={{
                    width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                    background: avatarColor(r.name || r.email), color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.7rem', fontWeight: 700,
                  }}>
                    {getInitials(...(r.name || r.email || '').split(' '))}
                  </span>
                )}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600, fontSize: 'var(--text-sm)' }}>{r.name}</span>
                  <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {ROLE_LABELS[r.role] || r.role}{r.is_mentor && ' · mentor'}{r.department && ` · ${r.department}`}
                  </span>
                </span>

                {/* Hard blocks first — only one can be the reason a row is off. */}
                {r.conflict ? (
                  <Flag icon="fa-ban" tone="danger">{r.conflict_reason}</Flag>
                ) : !r.track_eligible ? (
                  <Flag icon="fa-ban" tone="danger">
                    Not on the {context?.track_label || 'required'} panel
                  </Flag>
                ) : r.already_assigned ? (
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    Already on the panel
                  </span>
                ) : (
                  <span style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}>
                    {/* The confirmation the chair is after: serves this very
                        cluster on both tracks, not merely both somewhere. */}
                    {r.cluster_dual_track ? (
                      <Flag icon="fa-circle-check" tone="success">In-House + Hearing</Flag>
                    ) : r.cluster_match ? (
                      <Flag icon="fa-circle-check" tone="success">Cluster match</Flag>
                    ) : r.panel_unclassified ? (
                      <Flag icon="fa-circle-question" tone="warning">Not classified</Flag>
                    ) : r.cluster_mismatch ? (
                      <Flag icon="fa-triangle-exclamation" tone="warning">Other cluster</Flag>
                    ) : null}
                    {r.same_department && (
                      <Flag icon="fa-triangle-exclamation" tone="warning">Same department</Flag>
                    )}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
