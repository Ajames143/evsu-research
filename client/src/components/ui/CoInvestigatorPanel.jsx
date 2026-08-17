import { useState, useEffect } from 'react';
import api from '../../api/axios.js';
import { useToast } from './Toast.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { getInitials, avatarColor } from '../../utils/helpers.js';

/**
 * CoInvestigatorPanel
 * Manages adding / removing co-investigators for a proposal.
 *
 * Props:
 *   proposalId  – number (required, the saved proposal's ID)
 *   readOnly    – bool, hides add/remove controls
 */
export default function CoInvestigatorPanel({ proposalId, readOnly = false }) {
  const toast = useToast();
  const [list,    setList]    = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding,  setAdding]  = useState(false);
  const [form,    setForm]    = useState({ name: '', email: '', role: 'Co-Investigator' });
  const [removeTarget, setRemoveTarget] = useState(null);

  const fetchList = () => {
    if (!proposalId) { setLoading(false); return; }
    api.get(`/co-investigators/proposal/${proposalId}`)
      .then(r => setList(r.data.data?.co_investigators || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(fetchList, [proposalId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Name is required.'); return; }
    setAdding(true);
    try {
      await api.post(`/co-investigators/proposal/${proposalId}`, form);
      toast.success('Co-investigator added.');
      setForm({ name: '', email: '', role: 'Co-Investigator' });
      fetchList();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add co-investigator.');
    } finally { setAdding(false); }
  };

  const handleRemove = async (id) => {
    try {
      await api.delete(`/co-investigators/${id}`);
      toast.success('Removed.');
      setList(l => l.filter(x => x.id !== id));
    } catch {
      toast.error('Failed to remove.');
    }
  };

  const upd = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  if (!proposalId) return (
    <div style={{ padding: 'var(--space-4)', background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
      <i className="fas fa-info-circle" /> Save the proposal first to add co-investigators.
    </div>
  );

  return (
    <div>
      {/* List */}
      {loading ? (
        <div className="spinner" style={{ margin: '12px 0' }} />
      ) : list.length === 0 ? (
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
          No co-investigators added yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
          {list.map(ci => {
            const bg = avatarColor(ci.name);
            const initials = getInitials(ci.name.split(' ')[0], ci.name.split(' ')[1]);
            return (
              <div key={ci.id} style={{
                display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                padding: 'var(--space-3) var(--space-4)',
                background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)',
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', background: bg, color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.75rem', fontWeight: 700, flexShrink: 0,
                }}>
                  {initials}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {ci.name}
                    {ci.is_external === 1 && <span style={{ marginLeft: 6, fontSize: '0.65rem', fontWeight: 600, color: 'var(--color-accent)', background: 'var(--color-accent-light)', padding: '1px 6px', borderRadius: 8 }}>External</span>}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {ci.role}{ci.email ? ` · ${ci.email}` : ''}
                  </div>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    style={{ color: 'var(--color-danger)' }}
                    title="Remove"
                    onClick={() => setRemoveTarget(ci)}
                  >
                    <i className="fas fa-times" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add form */}
      {!readOnly && (
        <form onSubmit={handleAdd} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 'var(--space-3)', alignItems: 'end' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Full Name *</label>
            <input className="form-input" value={form.name} onChange={upd('name')} placeholder="Dr. Juan Dela Cruz" required />
          </div>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Email (optional)</label>
            <input className="form-input" type="email" value={form.email} onChange={upd('email')} placeholder="email@example.com" />
          </div>
          <button type="submit" className="btn btn--outline btn--sm" disabled={adding} style={{ marginBottom: 0, whiteSpace: 'nowrap' }}>
            {adding ? <i className="fas fa-spinner fa-spin" /> : <><i className="fas fa-plus" /> Add</>}
          </button>
        </form>
      )}

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && handleRemove(removeTarget.id)}
        title="Remove co-investigator?"
        message={removeTarget ? `Remove ${removeTarget.name} from this proposal's team?` : ''}
        confirmText="Remove"
        danger
      />
    </div>
  );
}
