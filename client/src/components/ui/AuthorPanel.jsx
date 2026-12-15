import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { authorsApi } from '../../api/authorsApi';
import { useToast } from './Toast.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { getInitials, avatarColor, rowNumber } from '../../utils/helpers.js';
import { useFetch } from '../../hooks/useFetch.js';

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
  const { user } = useAuth();
  const toast = useToast();
  const [list,    setList]    = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding,  setAdding]  = useState(false);
  const [busyId,  setBusyId]  = useState(null);
  const [form,    setForm]    = useState({ name: '', email: '', affiliation: '', instructor_id: null });
  const [mode,    setMode]    = useState('internal');
  const [selectedFacultyId, setSelectedFacultyId] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  const { data: facultyData } = useFetch('/faculty?per_page=300');
  const facultyList = facultyData?.data || [];

  const fetchList = () => {
    if (!proposalId) { setLoading(false); return; }
    authorsApi.forProposal(proposalId)
      .then(r => setList(r.data.data?.authors || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(fetchList, [proposalId]);

  const handleFacultySelect = (e) => {
    const fid = e.target.value;
    setSelectedFacultyId(fid);
    if (!fid) {
      setForm({ name: '', email: '', affiliation: '', instructor_id: null });
      return;
    }
    const f = facultyList.find(item => String(item.id) === String(fid));
    if (f) {
      const fullName = [f.first_name, f.last_name].filter(Boolean).join(' ');
      setForm({
        name: fullName,
        email: f.email || '',
        affiliation: f.department ? `${f.department}, EVSU` : 'Eastern Visayas State University',
        instructor_id: f.id,
      });
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Name is required.'); return; }
    setAdding(true);
    try {
      await authorsApi.add(proposalId, form);
      toast.success(form.instructor_id ? `${form.name} tagged as co-author (linked to account).` : 'Author added.');
      setForm({ name: '', email: '', affiliation: '', instructor_id: null });
      setSelectedFacultyId('');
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

  const firstMovable = list[0]?.author_role === 'lead' ? 1 : 0;

  const move = async (index, dir) => {
    const target = index + dir;
    // The lead is always author 1: it does not move, and no one moves above it.
    if (target < firstMovable || target >= list.length || index < firstMovable) return;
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
    <div className="author-panel">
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
            const myName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.name || '';
            const isSelf = Boolean(
              (user?.instructor_id && a.instructor_id && Number(a.instructor_id) === Number(user.instructor_id)) ||
              (user?.email && a.email && a.email.trim().toLowerCase() === user.email.trim().toLowerCase()) ||
              (myName && a.name && a.name.trim().toLowerCase() === myName.trim().toLowerCase())
            );

            return (
              <div key={a.id} className="author-panel__item" style={{
                padding: 'var(--space-3) var(--space-4)',
                background: isSelf ? 'rgba(14, 165, 233, 0.05)' : 'var(--bg-card-hover)',
                borderRadius: 'var(--radius-md)',
                border: isSelf
                  ? '1px solid rgba(14, 165, 233, 0.4)'
                  : isLead ? '1px solid var(--color-primary)' : '1px solid transparent',
              }}>
                {!readOnly && (
                  <div className="author-panel__reorder" style={i < firstMovable ? { visibility: 'hidden' } : undefined} aria-hidden={i < firstMovable || undefined}>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" disabled={i <= firstMovable} onClick={() => move(i, -1)} title="Move up">
                      <i className="fas fa-chevron-up" />
                    </button>
                    <button type="button" className="btn btn--ghost btn--icon btn--sm" disabled={i < firstMovable || i === list.length - 1} onClick={() => move(i, 1)} title="Move down">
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
                <div className="author-panel__identity">
                  <div className="author-panel__name-line">
                    <span className="author-panel__name">{a.name}</span>
                    {isSelf && (
                      <span style={{
                        marginLeft: 6, fontSize: '0.65rem', fontWeight: 700,
                        background: 'rgba(14, 165, 233, 0.18)', color: '#0284c7',
                        padding: '1px 6px', borderRadius: 8,
                      }}>
                        You
                      </span>
                    )}
                    <span style={{
                      marginLeft: 6, fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase',
                      color: isLead ? 'var(--color-primary)' : 'var(--text-muted)',
                      background: isLead ? 'var(--color-primary-light)' : 'var(--border-color-subtle)',
                      padding: '1px 6px', borderRadius: 8,
                    }}>
                      {isLead ? 'Lead' : 'Co-author'}
                    </span>
                    {a.is_external === 1 ? (
                      <span style={{ marginLeft: 6, fontSize: '0.65rem', fontWeight: 600, color: 'var(--color-accent)', background: 'var(--color-accent-light)', padding: '1px 6px', borderRadius: 8 }}>
                        External
                      </span>
                    ) : (
                      !isLead && (
                        <span style={{
                          marginLeft: 6, fontSize: '0.65rem', fontWeight: 600,
                          color: '#0284c7', background: 'rgba(14, 165, 233, 0.12)',
                          padding: '1px 6px', borderRadius: 8,
                        }} title="Linked to faculty account — automatically appears in their profile and portfolio">
                          <i className="fas fa-link" style={{ fontSize: '0.6rem', marginRight: 3 }} />
                          Profile Linked
                        </span>
                      )
                    )}
                  </div>
                  <div className="author-panel__details">
                    {a.email || a.affiliation
                      ? [a.email, a.affiliation].filter(Boolean).join(' · ')
                      : <span style={{ fontStyle: 'italic' }}>No email or affiliation recorded</span>}
                  </div>
                </div>
                {!readOnly && (
                  <div className="author-panel__actions">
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
        <div style={{
          padding: 'var(--space-4)',
          background: 'var(--bg-card-hover)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-color)',
        }}>
          {/* Mode Switcher */}
          <div className="author-panel__mode-switch">
            <button
              type="button"
              className={`btn btn--sm author-panel__mode-button ${mode === 'internal' ? 'btn--primary' : 'btn--ghost'}`}
              onClick={() => {
                setMode('internal');
                setForm({ name: '', email: '', affiliation: '', instructor_id: null });
                setSelectedFacultyId('');
              }}
              style={{ fontSize: '0.78rem', padding: '4px 12px' }}
            >
              <i className="fas fa-user-tag" /> Tag EVSU Faculty (Auto-sync)
            </button>
            <button
              type="button"
              className={`btn btn--sm author-panel__mode-button ${mode === 'external' ? 'btn--outline' : 'btn--ghost'}`}
              onClick={() => {
                setMode('external');
                setForm({ name: '', email: '', affiliation: '', instructor_id: null });
                setSelectedFacultyId('');
              }}
              style={{ fontSize: '0.78rem', padding: '4px 12px' }}
            >
              <i className="fas fa-globe" /> External Co-Author
            </button>
          </div>

          <form onSubmit={handleAdd}>
            {mode === 'internal' ? (
              <div className="author-panel__add-internal">
                <div className="author-panel__faculty-field">
                  <label className="form-label" style={{ fontSize: '0.78rem', marginBottom: 4 }}>
                    Select Faculty Member to Tag as Co-Author *
                  </label>
                  <select
                    className="form-input"
                    value={selectedFacultyId}
                    onChange={handleFacultySelect}
                    required
                  >
                    <option value="">— Select Faculty Member —</option>
                    {facultyList.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.last_name}, {f.first_name} {f.department ? `(${f.department})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="btn btn--primary btn--sm author-panel__tag-button"
                  disabled={adding || !selectedFacultyId}
                  style={{ whiteSpace: 'nowrap', height: 38 }}
                >
                  {adding ? <i className="fas fa-spinner fa-spin" /> : <><i className="fas fa-user-plus" /> Tag as Co-Author</>}
                </button>
              </div>
            ) : (
              <div className="cluster" style={{ alignItems: 'flex-end' }}>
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
                  <input className="form-input" value={form.affiliation} onChange={upd('affiliation')} placeholder="e.g. Visayas State University" />
                </div>
                <button type="submit" className="btn btn--outline btn--sm" disabled={adding} style={{ marginBottom: 0, whiteSpace: 'nowrap' }}>
                  {adding ? <i className="fas fa-spinner fa-spin" /> : <><i className="fas fa-plus" /> Add</>}
                </button>
              </div>
            )}
          </form>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
            <i className="fas fa-circle-check" style={{ color: 'var(--color-success)', marginRight: 5 }} />
            Tagged faculty co-authors will automatically see this study in their research portfolio and profile — no duplicate upload required.
          </div>
        </div>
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
