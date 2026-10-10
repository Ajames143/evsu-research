import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { usersApi } from '../../api/usersApi';
import { authApi } from '../../api/authApi';
import { panelMembersApi } from '../../api/panelMembersApi';
import { programsApi } from '../../api/orgUnitsApi';
import { FEATURES } from '../../config/features.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import PasswordInput from '../../components/ui/PasswordInput.jsx';
import PasswordRequirements, { passwordProblem } from '../../components/ui/PasswordRequirements.jsx';
import { rowNumber } from '../../utils/helpers.js';
import { ACADEMIC_RANKS } from '../../utils/constants.js';
import { useOrgUnits } from '../../hooks/useOrgUnits.js';
import LoadError from '../../components/ui/LoadError.jsx';

/* ── helpers ── */
const AVATAR_COLORS = [
  '#8B1218', '#1E3A8A', '#D97706', '#059669', '#7C3AED',
  '#DB2777', '#0891B2', '#65A30D', '#DC2626', '#0D9488',
];
function avatarColor(str = '') {
  const idx = [...str].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}
function getInitials(first, last) {
  return ((first?.[0] || '') + (last?.[0] || '')).toUpperCase() || '??';
}
function displayName(u) {
  if (u.first_name || u.last_name)
    return [u.first_name, u.last_name].filter(Boolean).join(' ');
  return u.email.split('@')[0];
}
function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const diff = (Date.now() - new Date(dateStr)) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
  const d = Math.floor(diff / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
/* Rows per page — capped at 100 because that is the server's own per_page ceiling. */
const PER_PAGE_OPTIONS = [25, 50, 100];
const DEFAULT_PER_PAGE = 25;

const emptyUserForm = {
  email: '',
  password: '',
  password_confirm: '',
  role: 'faculty',
  position: '',
  is_mentor: false,
  first_name: '',
  last_name: '',
  department_id: '',
  program_id: '',
  academic_rank: '',
  campus: '',
  scope_campus: '',
  scope_college: '',
};
function fmtDate(ds) {
  if (!ds) return '—';
  return new Date(ds).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

/* Role badge */
const ROLE_STYLE = {
  admin: { bg: '#FEE2E2', color: '#B91C1C', label: 'Administrator' },
  coordinator: { bg: '#D1FAE5', color: '#065F46', label: 'Research Coordinator' },
  faculty: { bg: '#FEF9C3', color: '#92400E', label: 'Faculty' },
  staff: { bg: '#E0E7FF', color: '#3730A3', label: 'Staff' },
  director: { bg: '#DBEAFE', color: '#1D4ED8', label: 'Director' },
  executive: { bg: '#EDE9FE', color: '#5B21B6', label: 'Executive' },
};

/** Roles that can be limited to one campus or college (migration 085). */
const SCOPED_ROLES = ['coordinator', 'executive'];

/** A coordinator's or executive's area, as shown under their role. */
function scopeText(u) {
  if (!SCOPED_ROLES.includes(u.role)) return null;
  const parts = [u.scope_campus, u.scope_college].filter(Boolean);
  if (parts.length) return parts.join(' · ');
  return u.role === 'executive' ? 'University-wide' : 'No area assigned — sees nothing';
}
const POSITION_LABELS = { head: 'Head', rmeo: 'RMEO' };
function RoleBadge({ role, position }) {
  const s = ROLE_STYLE[role] || { bg: '#F3F4F6', color: '#374151', label: role };
  const label = role === 'admin' && position ? `${s.label} (${POSITION_LABELS[position] || position})` : s.label;
  return (
    <span style={{
      background: s.bg, color: s.color,
      padding: '3px 10px', borderRadius: 999,
      fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

// StatusBadge is imported from '../../components/ui/StatusBadge.jsx'.
// Pass the `active` boolean prop: <StatusBadge active={u.is_active} />

/* Stat card */
function StatCard({ label, value, icon, iconBg, iconColor, border, loading }) {
  return (
    <div style={{
      background: '#fff', border: '1px solid #E5E7EB',
      borderTop: `3px solid ${border}`,
      borderRadius: 12, padding: '18px 20px',
      display: 'flex', alignItems: 'center', gap: 14,
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
      flex: 1,
    }}>
      <div style={{
        width: 44, height: 44, borderRadius: 10,
        background: iconBg, color: iconColor,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '1.125rem', flexShrink: 0,
      }}>
        <i className={icon} />
      </div>
      <div>
        <div style={{ fontSize: '0.7rem', color: '#6B7280', fontWeight: 500, marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: '1.625rem', fontWeight: 800, color: '#111827', lineHeight: 1.1, fontFamily: 'Outfit,sans-serif' }}>
          {loading ? '—' : value}
        </div>
      </div>
    </div>
  );
}

/* ── Panel membership (server/migrations/075_review_panel_members.sql) ──
   A reviewer is filed under a cluster *and* a review track. The track is not
   a choice made at assignment time — a proposal is heard at Research Hearing
   and a complete paper at In-House Review — so what is recorded here is what
   each reviewer is standing cleared for. Someone filed under a cluster on
   both tracks is the "serves both" case the chair looks for. */
const TRACK_ORDER = ['in_house', 'hearing'];
const TRACK_SHORT = { in_house: 'In-House', hearing: 'Hearing' };

/** A reviewer's memberships, one chip per cluster, tracks folded in. */
function MembershipChips({ rows }) {
  if (!rows?.length) {
    return (
      <span style={{ color: '#9CA3AF', fontSize: '0.8125rem', fontStyle: 'italic' }}>
        Not classified
      </span>
    );
  }

  const byCluster = new Map();
  for (const r of rows) {
    if (!byCluster.has(r.cluster)) byCluster.set(r.cluster, new Set());
    byCluster.get(r.cluster).add(r.track);
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {[...byCluster.entries()].map(([cluster, tracks]) => {
        const both = tracks.has('in_house') && tracks.has('hearing');
        const shown = TRACK_ORDER.filter(t => tracks.has(t)).map(t => TRACK_SHORT[t]).join(' + ');
        return (
          <span
            key={cluster}
            title={`${cluster} — ${shown}`}
            style={{
              background: both ? '#DCFCE7' : '#F3F4F6',
              color: both ? '#065F46' : '#374151',
              border: `1px solid ${both ? '#86EFAC' : '#E5E7EB'}`,
              padding: '2px 9px', borderRadius: 999,
              fontSize: '0.7rem', fontWeight: 600, whiteSpace: 'nowrap',
            }}
          >
            {both && <i className="fas fa-circle-check" style={{ marginRight: 5 }} />}
            {cluster} · {shown}
          </span>
        );
      })}
    </div>
  );
}

/* ── Main Component ── */
export default function UserManagement() {
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames } = useOrgUnits();
  const { user: me } = useAuth();

  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState(emptyUserForm);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [selectedUser, setSelectedUser] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  // ── Panel membership ─────────────────────────────────────────────────────
  const [tab, setTab] = useState('users');
  const [roster, setRoster] = useState(null);      // { clusters, tracks, memberships }
  const [panelUser, setPanelUser] = useState(null);
  const [panelDraft, setPanelDraft] = useState(new Set()); // "<cluster label>::<track>"
  const [panelSaving, setPanelSaving] = useState(false);
  const [panelError, setPanelError] = useState('');

  // ── Confirm dialog (replaces browser confirm/alert) ──────────────────────
  const [confirm, setConfirm] = useState(null); // { message, onConfirm }
  const [actionError, setActionError] = useState('');

  // Debounced search
  const [debSearch, setDebSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    programsApi.list()
      .then(r => setPrograms(r.data.data?.units || []))
      .catch(() => setPrograms([]));
    authApi.departments()
      .then(r => setDepartments(r.data))
      .catch(() => {});
  }, []);

  const fetchRoster = useCallback(() => (
    panelMembersApi.roster()
      .then(r => setRoster(r.data))
      .catch(() => {})
  ), []);

  useEffect(() => { if (FEATURES.evaluatorScoring) fetchRoster(); }, [fetchRoster]);

  // Keyed by cluster *label*, not option id: migration 054 duplicated the
  // cluster list per form type, so the same cluster has more than one id and
  // only the label is stable across them.
  const openPanelModal = (u) => {
    const rows = roster?.memberships?.[u.id] || [];
    setPanelUser(u);
    setPanelDraft(new Set(rows.map(r => `${r.cluster}::${r.track}`)));
    setPanelError('');
  };

  const togglePanelCell = (clusterLabel, track) => setPanelDraft(prev => {
    const next = new Set(prev);
    const key = `${clusterLabel}::${track}`;
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const savePanelMembership = async () => {
    setPanelSaving(true);
    setPanelError('');
    try {
      const memberships = [];
      for (const c of roster?.clusters || []) {
        for (const t of roster?.tracks || []) {
          if (panelDraft.has(`${c.label}::${t.value}`)) {
            memberships.push({ cluster_option_id: c.id, track: t.value });
          }
        }
      }
      await panelMembersApi.replaceForUser(panelUser.id, memberships);
      await fetchRoster();
      setPanelUser(null);
    } catch (e) {
      setPanelError(e.response?.data?.error || 'Failed to save panel membership.');
    } finally {
      setPanelSaving(false);
    }
  };

  // ── fetchUsers declared FIRST so it can be called by handleSubmitForm ────
  const fetchUsers = useCallback(() => {
    setLoading(true); setError('');
    const params = { page, per_page: perPage };
    if (debSearch) params.search = debSearch;
    if (role)      params.role = role;
    if (status)    params.status = status;

    usersApi.list(params)
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load users.'))
      .finally(() => setLoading(false));
  }, [page, perPage, debSearch, role, status]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);
  useEffect(() => { document.title = 'User Management | EVSU RMEIMS'; }, []);

  const users = data?.data || [];
  const meta  = data?.meta  || {};
  const stats = data?.stats || { total: 0, active: 0, inactive: 0 };

  // ── Modal helpers ────────────────────────────────────────────────────────
  const resetForm = () => {
    setForm(emptyUserForm);
    setFormError('');
    setFormSuccess('');
    setSelectedUser(null);
  };

  const openCreateModal = () => {
    resetForm();
    setModalMode('create');
    setModalOpen(true);
  };

  const openEditModal = (u) => {
    setSelectedUser(u);
    setForm({
      email:         u.email         || '',
      password:      '',
      password_confirm: '',
      role:          u.role          || 'faculty',
      position:      u.position      || '',
      is_mentor:     !!u.is_mentor,
      first_name:    u.first_name    || '',
      last_name:     u.last_name     || '',
      department_id: u.department_id || '',
      program_id:    u.program_id    || '',
      academic_rank: u.academic_rank || '',
      campus:        u.campus        || '',
      scope_campus:  u.scope_campus  || '',
      scope_college: u.scope_college || '',
    });
    setFormError('');
    setFormSuccess('');
    setModalMode('edit');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setFormError('');
    setFormSuccess('');
    setSelectedUser(null);
  };

  const handleFormChange = (key) => (e) => {
    setForm(f => ({ ...f, [key]: e.target.value }));
  };

  const handleFormCheckboxChange = (key) => (e) => {
    setForm(f => ({ ...f, [key]: e.target.checked }));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setSaving(true);
    try {
      // ── Validate before building payload ──────────────────────────────────
      if (modalMode === 'create') {
        if (!form.password)
          throw new Error('Password is required.');
        if (!form.password_confirm)
          throw new Error('Please confirm your password.');
      }

      if (form.password) {
        const pwProblem = passwordProblem(form.password);
        if (pwProblem) throw new Error(pwProblem);
        if (form.password !== form.password_confirm)
          throw new Error('Passwords do not match.');
      }

      if (form.role === 'faculty') {
        if (!form.first_name.trim())
          throw new Error('First name is required for faculty.');
        if (!form.last_name.trim())
          throw new Error('Last name is required for faculty.');
        if (!form.department_id)
          throw new Error('Department is required for faculty.');
      }

      // ── Build payload ──────────────────────────────────────────────────────
      const payload = {
        email:         form.email.trim(),
        role:          form.role,
        position:      form.role === 'admin' ? form.position || undefined : undefined,
        is_mentor:     form.role === 'faculty' ? form.is_mentor : undefined,
        first_name:    form.first_name.trim(),
        last_name:     form.last_name.trim(),
        department_id: form.role === 'faculty' ? form.department_id : undefined,
        program_id:    form.role === 'faculty' ? form.program_id || null : undefined,
        // Both live on the faculty profile, so they only travel with that role.
        academic_rank: form.role === 'faculty' ? form.academic_rank || null : undefined,
        campus:        form.role === 'faculty' ? form.campus        || null : undefined,
        // A coordinator's or executive's area; blank for an executive means university-wide.
        scope_campus:  SCOPED_ROLES.includes(form.role) ? form.scope_campus  || null : undefined,
        scope_college: SCOPED_ROLES.includes(form.role) ? form.scope_college || null : undefined,
      };

      if (form.password) {
        payload.password         = form.password;
        payload.password_confirm = form.password_confirm;
      }

      // ── Submit ─────────────────────────────────────────────────────────────
      if (modalMode === 'create') {
        await usersApi.create(payload);
        setFormSuccess('User created successfully.');
      } else if (selectedUser) {
        await usersApi.update(selectedUser.id, payload);
        setFormSuccess('User updated successfully.');
      }
      fetchUsers();
      setTimeout(closeModal, 700);
    } catch (err) {
      setFormError(err.response?.data?.error || err.message || 'Failed to save user.');
    } finally {
      setSaving(false);
    }
  };

  // ── Toggle / Delete with in-component confirm ────────────────────────────
  const handleToggle = (u) => {
    setActionError('');
    setConfirm({
      message: `${u.is_active ? 'Deactivate' : 'Activate'} ${displayName(u)}?`,
      danger: u.is_active,
      onConfirm: async () => {
        setConfirm(null);
        try {
          await usersApi.toggleActive(u.id);
          fetchUsers();
        } catch (e) {
          setActionError(e.response?.data?.error || 'Failed to update user status.');
        }
      },
    });
  };

  const handleDelete = (u) => {
    setActionError('');
    setConfirm({
      message: `Permanently delete ${displayName(u)}? This cannot be undone.`,
      danger: true,
      onConfirm: async () => {
        setConfirm(null);
        try {
          await usersApi.remove(u.id);
          fetchUsers();
        } catch (e) {
          setActionError(e.response?.data?.error || 'Failed to delete user.');
        }
      },
    });
  };

  return (
    <div style={{ padding: '32px' }}>

      {/* ── Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">User Management</h1>
          <p className="content__subtitle">Manage system users, roles, and access permissions.</p>
        </div>
        <button className="btn btn--primary" onClick={openCreateModal}>
          <i className="fas fa-user-plus" /> Add User
        </button>
      </div>

      {error && <LoadError message={error} onRetry={fetchUsers} style={{ marginBottom: 20 }} />}

      {/* ── Stat Cards ── */}
      <div className="grid-auto" style={{ '--grid-min': '13rem', gap: 16, marginBottom: 24 }}>
        <StatCard label="Total Users" value={stats.total} icon="fas fa-users" iconBg="#FFF0F0" iconColor="#DC2626" border="#DC2626" loading={loading} />
        <StatCard label="Active" value={stats.active} icon="fas fa-user-check" iconBg="#F0FFF4" iconColor="#059669" border="#059669" loading={loading} />
        <StatCard label="Inactive" value={stats.inactive} icon="fas fa-user-slash" iconBg="#FFF7ED" iconColor="#EA580C" border="#EA580C" loading={loading} />
      </div>

      {/* ── Tabs ── */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid #E5E7EB', marginBottom: 20 }}>
        {[
          { key: 'users', label: 'Users', icon: 'fas fa-users' },
          { key: 'panel', label: 'Review Panel', icon: 'fas fa-scale-balanced', hidden: !FEATURES.evaluatorScoring },
        ].filter(t => !t.hidden).map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '10px 16px', fontSize: '0.875rem',
              fontWeight: tab === t.key ? 700 : 500,
              color: tab === t.key ? 'var(--color-primary)' : '#6B7280',
              borderBottom: `2px solid ${tab === t.key ? 'var(--color-primary)' : 'transparent'}`,
              marginBottom: -1,
            }}
          >
            <i className={t.icon} style={{ marginRight: 7 }} />{t.label}
          </button>
        ))}
      </div>

      {/* ── Search + Filters ── */}
      <div className="cluster" style={{ gap: 12, marginBottom: 20 }}>
        {/* Search */}
        <div className="cluster__grow" style={{ flexBasis: '16rem', position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.85rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search users..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 38 }}
          />
        </div>

        {/* Role dropdown */}
        <div className="cluster__grow" style={{ flexBasis: '10rem', maxWidth: '15rem', position: 'relative' }}>
          <select
            className="form-input"
            value={role}
            onChange={e => { setRole(e.target.value); setPage(1); }}
            style={{ appearance: 'none', paddingRight: 32, minWidth: 130 }}
          >
            <option value="">All Roles</option>
            <option value="admin">Administrator</option>
            <option value="coordinator">Research Coordinator</option>
            <option value="faculty">Faculty</option>
            <option value="staff">Staff</option>
            <option value="director">Director</option>
            <option value="executive">Executive</option>
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
          }} />
        </div>

        {/* Status dropdown */}
        <div className="cluster__grow" style={{ flexBasis: '9rem', maxWidth: '14rem', position: 'relative' }}>
          <select
            className="form-input"
            value={status}
            onChange={e => { setStatus(e.target.value); setPage(1); }}
            style={{ appearance: 'none', paddingRight: 32, minWidth: 120 }}
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
          }} />
        </div>
      </div>

      {/* ── Table ── */}
      {tab === 'users' && (
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>#</th>
                {['User', 'Email', 'Role', 'Status', 'Last Login', 'Created', 'Actions'].map(h => (
                  <th key={h} style={{ paddingLeft: 16, paddingRight: 16 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ padding: 40, textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }}>
                    <i className="fas fa-users" style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.3 }} />
                    No users found
                  </td>
                </tr>
              ) : users.map((u, i) => {
                const name = displayName(u);
                const initials = getInitials(u.first_name, u.last_name || u.email);
                const color = avatarColor(name);
                const isMe = u.id === me?.id;

                return (
                  <tr key={u.id}>
                    {/* Sequential display number — not the database id */}
                    <td className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>{rowNumber(i, meta)}</td>

                    {/* User */}
                    <td style={{ paddingLeft: 16, paddingRight: 16 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {u.photo ? (
                          <img
                            src={`/uploads/photos/${u.photo}`}
                            alt={name}
                            style={{
                              width: 36, height: 36, borderRadius: '50%', objectFit: 'cover',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <div style={{
                            width: 36, height: 36, borderRadius: '50%',
                            background: color, color: '#fff',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 700, fontSize: '0.6875rem', flexShrink: 0, userSelect: 'none',
                          }}>
                            {initials}
                          </div>
                        )}
                        <div>
                          <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.875rem' }}>{name}</span>
                          {isMe && (
                            <span style={{
                              marginLeft: 6, background: '#FEE2E2', color: '#B91C1C',
                              fontSize: '0.6875rem', fontWeight: 600,
                              padding: '1px 7px', borderRadius: 999,
                            }}>you</span>
                          )}
                          {/* Designation, derived from the school this member
                              heads (System Configuration → Schools). Comes back
                              already joined as a comma-separated list on the
                              rare account heading more than one. */}
                          {u.head_of_schools && (
                            <div style={{
                              marginTop: 2, fontSize: '0.6875rem', fontWeight: 600,
                              color: 'var(--color-primary)',
                            }}>
                              <i className="fas fa-user-tie" style={{ marginRight: 5 }} />
                              Head — {u.head_of_schools}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Email */}
                    <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>{u.email}</td>

                    {/* Role */}
                    <td>
                      <RoleBadge role={u.role} position={u.position} />
                      {scopeText(u) && (
                        <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{scopeText(u)}</span>
                      )}
                    </td>

                    {/* Status */}
                    <td><StatusBadge active={u.is_active} /></td>

                    {/* Last Login */}
                    <td style={{ color: '#6B7280', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                      {timeAgo(u.last_login)}
                    </td>

                    {/* Created */}
                    <td style={{ color: '#6B7280', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                      {fmtDate(u.created_at)}
                    </td>

                    {/* Actions */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {/* Edit */}
                        <button
                          className="btn btn--ghost btn--icon btn--sm"
                          title="Edit user"
                          style={{ border: 'none', color: '#374151' }}
                          onClick={() => openEditModal(u)}
                        >
                          <i className="fas fa-pencil" />
                        </button>

                        {/* View — only users who actually have a faculty
                            profile to open (the LEFT JOIN leaves faculty_id
                            null for admins, staff and directors). */}
                        {u.faculty_id && (
                          <Link
                            to={`/faculty/${u.faculty_id}`}
                            className="btn btn--ghost btn--icon btn--sm"
                            title="View faculty profile"
                            style={{ border: 'none', color: '#374151' }}
                          >
                            <i className="fas fa-eye" />
                          </Link>
                        )}

                        {isMe ? (
                          <span style={{ color: '#D1D5DB', fontSize: '0.875rem', paddingLeft: 4 }}>—</span>
                        ) : (
                          <>
                            {/* Toggle active */}
                            <button
                              onClick={() => handleToggle(u)}
                              title={u.is_active ? 'Deactivate' : 'Activate'}
                              style={{
                                width: 28, height: 28, borderRadius: 6,
                                border: `1px solid ${u.is_active ? '#FCA5A5' : '#86EFAC'}`,
                                background: 'transparent',
                                color: u.is_active ? '#EF4444' : '#16A34A',
                                cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '0.8rem', transition: 'all 0.15s',
                              }}
                              onMouseEnter={e => { e.currentTarget.style.background = u.is_active ? '#FEE2E2' : '#DCFCE7'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                            >
                              <i className={u.is_active ? 'fas fa-ban' : 'fas fa-check'} />
                            </button>

                            {/* Delete */}
                            <button
                              onClick={() => handleDelete(u)}
                              title="Delete user"
                              style={{
                                width: 28, height: 28, borderRadius: 6,
                                border: '1px solid #FCA5A5', background: 'transparent',
                                color: '#EF4444', cursor: 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '0.8rem', transition: 'all 0.15s',
                              }}
                              onMouseEnter={e => { e.currentTarget.style.background = '#FEE2E2'; }}
                              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                            >
                              <i className="fas fa-trash" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && meta.total > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 12, padding: '14px 24px', borderTop: '1px solid #F3F4F6', flexWrap: 'wrap',
          }}>
            <span style={{ fontSize: '0.8125rem', color: '#6B7280' }}>
              Showing {((meta.page - 1) * meta.per_page) + 1}–{Math.min(meta.page * meta.per_page, meta.total)} of {meta.total}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              {meta.total > PER_PAGE_OPTIONS[0] && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', fontSize: '0.8125rem', color: '#6B7280' }}>
                  Rows per page
                  <select
                    className="form-select"
                    value={perPage}
                    onChange={e => { setPerPage(Number(e.target.value)); setPage(1); }}
                    style={{ width: 'auto', padding: '4px 26px 4px 10px', fontSize: '0.8rem' }}
                  >
                    {PER_PAGE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              )}

              {meta.last_page > 1 && (
                <div style={{ display: 'flex', gap: 4 }}>
                  <button className="btn btn--ghost btn--sm" disabled={meta.page <= 1} onClick={() => setPage(p => p - 1)} aria-label="Previous page" title="Previous page">
                    <i className="fas fa-chevron-left" />
                  </button>
                  {Array.from({ length: meta.last_page }, (_, i) => i + 1)
                    .filter(n => n === 1 || n === meta.last_page || Math.abs(n - meta.page) <= 1)
                    .reduce((acc, n, i, arr) => { if (i > 0 && n - arr[i - 1] > 1) acc.push('…'); acc.push(n); return acc; }, [])
                    .map((n, i) =>
                      n === '…'
                        ? <span key={`e${i}`} style={{ padding: '4px 6px', color: '#9CA3AF' }}>…</span>
                        : <button key={n} className={`btn btn--sm ${n === meta.page ? 'btn--primary' : 'btn--ghost'}`} onClick={() => setPage(n)}>{n}</button>
                    )}
                  <button className="btn btn--ghost btn--sm" disabled={meta.page >= meta.last_page} onClick={() => setPage(p => p + 1)} aria-label="Next page" title="Next page">
                    <i className="fas fa-chevron-right" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* ── Review Panel tab ── */}
      {tab === 'panel' && FEATURES.evaluatorScoring && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 24px', borderBottom: '1px solid #F3F4F6', fontSize: '0.8125rem', color: '#6B7280' }}>
            Record which cluster each reviewer sits for, and on which track. Assignment refuses a
            reviewer who is not cleared for the track a submission is on, and flags one whose
            cluster does not match. A reviewer with nothing recorded is treated as unclassified
            rather than blocked.
          </div>
          <div className="table-scroll">
            <table className="table" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>#</th>
                  {['User', 'Role', 'Panel Membership', 'Actions'].map(h => (
                    <th key={h} style={{ paddingLeft: 16, paddingRight: 16 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5} style={{ padding: 40, textAlign: 'center' }}>
                      <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }}>
                      No users found
                    </td>
                  </tr>
                ) : users.map((u, i) => (
                  <tr key={u.id}>
                    <td className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>{rowNumber(i, meta)}</td>
                    <td style={{ paddingLeft: 16, paddingRight: 16 }}>
                      <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.875rem' }}>{displayName(u)}</span>
                      <div style={{ color: '#6B7280', fontSize: '0.75rem' }}>{u.email}</div>
                    </td>
                    <td>
                      <RoleBadge role={u.role} position={u.position} />
                      {scopeText(u) && (
                        <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{scopeText(u)}</span>
                      )}
                    </td>
                    <td style={{ paddingLeft: 16, paddingRight: 16 }}>
                      <MembershipChips rows={roster?.memberships?.[u.id]} />
                    </td>
                    <td>
                      <button
                        className="btn btn--ghost btn--sm"
                        onClick={() => openPanelModal(u)}
                        disabled={!roster}
                      >
                        <i className="fas fa-pencil" /> Edit membership
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Panel membership editor ── */}
      <Modal
        open={!!panelUser}
        onClose={() => setPanelUser(null)}
        title={panelUser ? `Panel Membership — ${displayName(panelUser)}` : 'Panel Membership'}
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setPanelUser(null)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={savePanelMembership} disabled={panelSaving}>
              {panelSaving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Save Membership'}
            </button>
          </>
        )}
      >
        <FlashMessage type="danger" message={panelError} onClose={() => setPanelError('')} />
        <p style={{ fontSize: '0.8125rem', color: '#6B7280', marginBottom: 16 }}>
          Tick each track this reviewer may sit on, per cluster. Ticking both for one cluster is
          what confirms they serve that cluster on the In-House and Hearing panels alike.
        </p>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th style={{ paddingLeft: 12 }}>Cluster</th>
                {(roster?.tracks || []).map(t => (
                  <th key={t.value} style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{t.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(roster?.clusters || []).map(c => (
                <tr key={c.id}>
                  <td style={{ paddingLeft: 12, fontSize: '0.8125rem' }}>{c.label}</td>
                  {(roster?.tracks || []).map(t => (
                    <td key={t.value} style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={panelDraft.has(`${c.label}::${t.value}`)}
                        onChange={() => togglePanelCell(c.label, t.value)}
                        aria-label={`${c.label} — ${t.label}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={modalMode === 'create' ? 'Add User' : 'Edit User'}
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={closeModal}>Cancel</button>
            <button type="submit" form="user-form" className="btn btn--primary" disabled={saving}>
              {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (modalMode === 'create' ? 'Create User' : 'Save Changes')}
            </button>
          </>
        )}
      >
        <form id="user-form" onSubmit={handleSubmitForm}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />
          <FlashMessage type="success" message={formSuccess} onClose={() => setFormSuccess('')} />

          <div className="form-group">
            <label className="form-label">Email Address *</label>
            <input
              type="email"
              className="form-input"
              value={form.email}
              onChange={handleFormChange('email')}
              required
              placeholder="user@evsu.edu.ph"
            />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Role *</label>
              <select
                className="form-input"
                value={form.role}
                onChange={handleFormChange('role')}
                required
              >
                <option value="admin">Administrator</option>
                <option value="coordinator">Research Coordinator</option>
                <option value="faculty">Faculty</option>
                <option value="staff">Staff</option>
                <option value="director">Director</option>
                <option value="executive">Executive</option>
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Password {modalMode === 'edit' ? '(leave blank to keep current password)' : '*'}</label>
              <PasswordInput
                value={form.password}
                onChange={handleFormChange('password')}
                placeholder={modalMode === 'edit' ? '••••••••' : 'Create a password'}
                minLength={8}
                required={modalMode === 'create'}
                aria-label="Password"
                autoComplete="new-password"
              />
              {(modalMode === 'create' || form.password) && <PasswordRequirements password={form.password} />}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Confirm Password {modalMode === 'edit' ? '(only if changing password)' : '*'}</label>
            <PasswordInput
              value={form.password_confirm}
              onChange={handleFormChange('password_confirm')}
              placeholder={modalMode === 'edit' ? 'Repeat password if changing' : 'Repeat password'}
              minLength={modalMode === 'create' ? 8 : undefined}
              aria-label="Confirm password"
              autoComplete="new-password"
            />
          </div>

          {form.role === 'admin' && (
            <div className="form-group">
              <label className="form-label">Position</label>
              <select
                className="form-input"
                value={form.position}
                onChange={handleFormChange('position')}
              >
                <option value="">Select position…</option>
                <option value="head">Head</option>
                <option value="rmeo">RMEO</option>
              </select>
            </div>
          )}

          {SCOPED_ROLES.includes(form.role) && (
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Area — Campus</label>
                <select className="form-input" value={form.scope_campus} onChange={handleFormChange('scope_campus')}>
                  <option value="">Any campus</option>
                  {campusNames.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Area — College</label>
                <select className="form-input" value={form.scope_college} onChange={handleFormChange('scope_college')}>
                  <option value="">Any college</option>
                  {[...new Set(departments.map(d => d.college).filter(c => c && c !== 'Unassigned'))].sort().map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <span className="form-hint" style={{ flexBasis: '100%' }}>
                {form.role === 'coordinator'
                  ? 'A coordinator sees and acts on research from this campus or college only, and sees nothing until one is set.'
                  : 'Leave both blank for university-wide access, e.g. the President or a Vice President.'}
              </span>
            </div>
          )}

          {form.role === 'faculty' && (
            <>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">First Name *</label>
                  <input
                    className="form-input"
                    value={form.first_name}
                    onChange={handleFormChange('first_name')}
                    required
                    placeholder="First name"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Last Name *</label>
                  <input
                    className="form-input"
                    value={form.last_name}
                    onChange={handleFormChange('last_name')}
                    required
                    placeholder="Last name"
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Department *</label>
                <select
                  className="form-input"
                  value={form.department_id}
                  // A program belongs to one department, so a new department clears it.
                  onChange={e => setForm(f => ({ ...f, department_id: e.target.value, program_id: '' }))}
                  required
                >
                  <option value="">Select department…</option>
                  {departments.map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Program</label>
                <select
                  className="form-input"
                  value={form.program_id}
                  onChange={handleFormChange('program_id')}
                  disabled={!form.department_id}
                >
                  <option value="">No program</option>
                  {programs.filter(p => String(p.department_id) === String(form.department_id)).map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              {/* Both optional — a profile can be created before the rank or
                  campus is known, and the API rejects anything not offered here. */}
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Academic Rank</label>
                  <select
                    className="form-input"
                    value={form.academic_rank}
                    onChange={handleFormChange('academic_rank')}
                  >
                    <option value="">Select rank…</option>
                    {ACADEMIC_RANKS.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">School/Campus</label>
                  <select
                    className="form-input"
                    value={form.campus}
                    onChange={handleFormChange('campus')}
                  >
                    <option value="">Select campus…</option>
                    {campusNames.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              {FEATURES.evaluatorScoring && (
              <div className="form-group">
                <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={form.is_mentor}
                    onChange={handleFormCheckboxChange('is_mentor')}
                  />
                  Mentor
                </label>
              </div>
              )}
            </>
          )}
        </form>
      </Modal>

      {/* ── Confirm Dialog (shared component — consistent with the rest of the app) ── */}
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.onConfirm()}
        message={confirm?.message || ''}
        danger={!!confirm?.danger}
        confirmText="Confirm"
      />

      {/* ── Action error toast ── */}
      {actionError && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 1300,
          background: '#FEE2E2', color: '#B91C1C',
          border: '1px solid #FCA5A5',
          borderRadius: 10, padding: '12px 18px',
          display: 'flex', alignItems: 'center', gap: 10,
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
          fontSize: '0.875rem', fontWeight: 500, maxWidth: 360,
        }}>
          <i className="fas fa-exclamation-circle" />
          <span style={{ flex: 1 }}>{actionError}</span>
          <button
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#B91C1C', padding: 2 }}
            onClick={() => setActionError('')}
          >
            <i className="fas fa-times" />
          </button>
        </div>
      )}
    </div>
  );
}
