import { useState, useEffect } from 'react';
import { authorsApi } from '../../api/authorsApi';
import { useToast } from './Toast.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { getInitials, avatarColor, rowNumber } from '../../utils/helpers.js';

/**
 * AuthorPanel
 * Manages the Lead Author / Co-author roster for a proposal. Order and
 * roles can change at any point in the process — authorship isn't fixed
 * at submission time.
 *
 * Props:
 *   proposalId  – number (required, the saved proposal's ID)
 *   readOnly    – bool, hides add/remove/reorder controls
 */
export default function AuthorPanel({ proposalId, readOnly = false }) {
  const toast = useToast();
  const [list,    setList]    = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding,  setAdding]  = useState(false);
  const [busyId,  setBusyId]  = useState(null);
  const [form,    setForm]    = useState({ name: '', email: '', affiliation: '' });
  const [removeTarget, setRemoveTarget] = useState(null);

  const fetchList = () => {
    if (!proposalId) { setLoading(false); return; }
    authorsApi.forProposal(proposalId)
      .then(r => setList(r.data.data?.authors || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(fetchList, [proposalId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Name is required.'); return; }
    setAdding(true);
    try {
      await authorsApi.add(proposalId, form);
      toast.success('Author added.');
      setForm({ name: '', email: '', affiliation: '' });
      fetchList();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add author.');
    } finally { setAdding(false); }
  };

  const handleRemove = async (id) => {
    try {
      await authorsApi.remove(id);
      toast.success('Removed.');
      setList(l => l.filter(x => x.id !== id));
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to remove.');
    }
  };

  const promoteToLead = async (author) => {
    setBusyId(author.id);
    try {
      await authorsApi.promoteToLead(author.id);
      toast.success(`${author.name} is now the lead author.`);
      fetchList();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to change lead author.');
    } finally { setBusyId(null); }
  };

  const move = async (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    const reordered = [...list];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setList(reordered);
    try {
      await authorsApi.reorder(proposalId, reordered.map(a => a.id));
    } catch {
      toast.error('Failed to reorder authors.');
      fetchList();
    }
  };

  const upd = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  if (!proposalId) return (
    <div style={{ padding: 'var(--space-4)', background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
      <i className="fas fa-info-circle" /> Save the proposal first to add authors.
    </div>
  );

  return (
    <div>
      {/* List */}
      {loading ? (
        <div className="spinner" style={{ margin: '12px 0' }} />
      ) : list.length === 0 ? (
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
          No authors added yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
          {list.map((a, i) => {
            const bg = avatarColor(a.name);
            const initials = getInitials(a.name.split(' ')[0], a.name.split(' ')[1]);
            const isLead = a.author_role === 'lead';
            return (
              <div key={a.id} style={{
                display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                padding: 'var(--space-3) var(--space-4)',
                background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)',
                border: isLead ? '1px solid var(--color-primary)' : '1px solid transparent',
              }}>
                {!readOnly && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" disabled={i === 0} onClick={() => move(i, -1)} title="Move up">
                      <i className="fas fa-chevron-up" />
                    </button>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" disabled={i === list.length - 1} onClick={() => move(i, 1)} title="Move down">
                      <i className="fas fa-chevron-down" />
                    </button>
                  </div>
                )}
                {/* Sequential display number — not the database id */}
                <span style={{
                  fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)',
                  fontVariantNumeric: 'tabular-nums', minWidth: 16, textAlign: 'right', flexShrink: 0,
                }}>
                  {rowNumber(i)}
                </span>
                {a.photo ? (
                  <img
                    src={`/uploads/photos/${a.photo}`}
                    alt={a.name}
                    style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{
                    width: 36, height: 36, borderRadius: '50%', background: bg, color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.75rem', fontWeight: 700, flexShrink: 0,
                  }}>
                    {initials}
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {a.name}
                    <span style={{
                      marginLeft: 6, fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase',
                      color: isLead ? 'var(--color-primary)' : 'var(--text-muted)',
                      background: isLead ? 'var(--color-primary-light)' : 'var(--border-color-subtle)',
                      padding: '1px 6px', borderRadius: 8,
                    }}>
                      {isLead ? 'Lead' : 'Co-author'}
                    </span>
                    {a.is_external === 1 && <span style={{ marginLeft: 6, fontSize: '0.65rem', fontWeight: 600, color: 'var(--color-accent)', background: 'var(--color-accent-light)', padding: '1px 6px', borderRadius: 8 }}>External</span>}
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    {a.email || '—'}{a.affiliation ? ` · ${a.affiliation}` : ''}
                  </div>
                </div>
                {!readOnly && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    {!isLead && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busyId === a.id}
                        title="Make lead author"
                        onClick={() => promoteToLead(a)}
                      >
                        {busyId === a.id ? <i className="fas fa-spinner fa-spin" /> : 'Make Lead'}
                      </button>
                    )}
                    {!isLead && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--icon btn--sm"
                        style={{ color: 'var(--color-danger)' }}
                        title="Remove"
                        onClick={() => setRemoveTarget(a)}
                      >
                        <i className="fas fa-times" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add form */}
      {!readOnly && (
        <form onSubmit={handleAdd} className="cluster" style={{ alignItems: 'flex-end' }}>
          <div className="form-group cluster__grow" style={{ margin: 0, flexBasis: '14rem' }}>
            <label className="form-label">Full Name *</label>
            <input className="form-input" value={form.name} onChange={upd('name')} placeholder="Dr. Juan Dela Cruz" required />
          </div>
          <div className="form-group cluster__grow" style={{ margin: 0, flexBasis: '13rem' }}>
            <label className="form-label">Email (optional)</label>
            <input className="form-input" type="email" value={form.email} onChange={upd('email')} placeholder="email@example.com" />
          </div>
          <div className="form-group cluster__grow" style={{ margin: 0, flexBasis: '13rem' }}>
            <label className="form-label">Affiliation (optional)</label>
            <input className="form-input" value={form.affiliation} onChange={upd('affiliation')} placeholder="e.g. EVSU Main Campus" />
          </div>
          <button type="submit" className="btn btn--outline btn--sm" disabled={adding} style={{ marginBottom: 0, whiteSpace: 'nowrap' }}>
            {adding ? <i className="fas fa-spinner fa-spin" /> : <><i className="fas fa-plus" /> Add</>}
          </button>
        </form>
      )}

      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-3)' }}>
        <i className="fas fa-circle-info" /> Authorship order and roles can change at any point in the process.
      </p>

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && handleRemove(removeTarget.id)}
        title="Remove author?"
        message={removeTarget ? `Remove ${removeTarget.name} from this proposal's authors?` : ''}
        confirmText="Remove"
        danger
      />
    </div>
  );
}
