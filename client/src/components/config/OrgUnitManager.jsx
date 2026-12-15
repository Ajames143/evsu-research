import { useState, useEffect, useCallback, useRef } from 'react';
import { orgUnitApis } from '../../api/orgUnitsApi';
import { facultyApi } from '../../api/facultyApi';
import { invalidateOrgUnits } from '../../hooks/useOrgUnits.js';
import { useToast } from '../ui/Toast.jsx';
import Modal from '../ui/Modal.jsx';
import FlashMessage from '../ui/FlashMessage.jsx';
import { rowNumber } from '../../utils/helpers.js';
import { reportRefreshError } from '../../utils/backgroundRefresh.js';
import { useConfirm } from '../ui/ConfirmDialog.jsx';

/**
 * CRUD table for one organisational-unit list — campuses, schools or programs.
 *
 * All are the same resource with a different extra field (a campus has an
 * address, a school a home campus, a program its department), so one component drives both rather than
 * two near-identical screens drifting apart. Mirrors pages/Categories.jsx:
 * table plus modal form, with soft-retire as the everyday action.
 */
const LABELS = {
  campus: {
    title: 'Campuses',
    subtitle: 'The campus list every profile, proposal and report filter offers.',
    icon: 'fa-building-columns',
    singular: 'Campus',
    namePlaceholder: 'e.g. Tanauan',
    empty: 'Add the first campus so faculty can select one on their profile.',
  },
  school: {
    title: 'Schools',
    subtitle: 'The schools offered on the submission and call-for-proposals forms.',
    icon: 'fa-school',
    singular: 'School',
    namePlaceholder: 'e.g. School of Engineering',
    empty: 'Add the first school so it appears on the submission forms.',
  },
  program: {
    title: 'Programs',
    subtitle: 'Academic programs under each department, for faculty profiles and reports by program.',
    icon: 'fa-graduation-cap',
    singular: 'Program',
    namePlaceholder: 'e.g. BS Computer Science',
    empty: 'Add the first program so faculty can be assigned to one.',
  },
};

const emptyForm = { name: '', code: '', sort_order: 0, address: '', campus_id: '', head_faculty_id: '', department_id: '' };

export default function OrgUnitManager({ kind }) {
  const confirm = useConfirm();
  const api = orgUnitApis[kind];
  const labels = LABELS[kind];
  const toast = useToast();

  const [units, setUnits] = useState([]);
  const [campuses, setCampuses] = useState([]);
  const [departments, setDepartments] = useState([]);
  // Only schools have a head, so the roster is fetched for that kind alone.
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState('create');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchUnits = useCallback(({ background = false } = {}) => {
    if (!background) setLoading(true);
    // `true` — retired units stay listed here so an admin can re-enable one.
    api.list(true)
      .then(r => setUnits(r.data.data?.units || []))
      .catch(e => {
        // A refresh after a save keeps the rows on screen and reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else setError(e.response?.data?.error || `Failed to load ${labels.title.toLowerCase()}.`);
      })
      .finally(() => setLoading(false));
  }, [api, labels.title]);

  useEffect(() => { fetchUnits(); }, [fetchUnits]);

  // A school's home campus is picked from the active campus list.
  useEffect(() => {
    if (kind !== 'school') return;
    orgUnitApis.campus.list()
      .then(r => setCampuses(r.data.data?.units || []))
      .catch(() => setCampuses([]));
  }, [kind]);

  // A program's department is picked from the department list.
  useEffect(() => {
    if (kind !== 'program') return;
    facultyApi.departments()
      .then(r => setDepartments(Array.isArray(r.data) ? r.data : (r.data.data || [])))
      .catch(() => setDepartments([]));
  }, [kind]);

  // The roster behind the School Head picker. One page at the API's maximum
  // covers the faculty list; the picker is a plain select, not a search.
  useEffect(() => {
    if (kind !== 'school') return;
    facultyApi.list({ per_page: 100 })
      .then(r => setFacultyList(r.data.data || []))
      .catch(() => setFacultyList([]));
  }, [kind]);

  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const openCreate = () => {
    setMode('create');
    setEditing(null);
    setForm({ ...emptyForm, sort_order: units.length + 1 });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (unit) => {
    setMode('edit');
    setEditing(unit);
    setForm({
      name: unit.name,
      code: unit.code || '',
      sort_order: unit.sort_order ?? 0,
      address: unit.address || '',
      campus_id: unit.campus_id ?? '',
      head_faculty_id: unit.head_faculty_id ?? '',
      department_id: unit.department_id ?? '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) { setFormError(`${labels.singular} name is required.`); return; }

    // Only the fields this kind actually has.
    const body = { name: form.name.trim(), code: form.code.trim(), sort_order: form.sort_order };
    if (kind === 'campus') body.address = form.address.trim();
    if (kind === 'program') {
      if (!form.department_id) { setFormError('Choose the department this program belongs to.'); return; }
      body.department_id = form.department_id;
    }
    if (kind === 'school') {
      body.campus_id = form.campus_id === '' ? null : form.campus_id;
      // '' clears the headship — that is how a school is marked vacant.
      body.head_faculty_id = form.head_faculty_id === '' ? null : form.head_faculty_id;
    }

    setSaving(true);
    try {
      if (mode === 'create') {
        await api.create(body);
        toast.success(`${labels.singular} created.`);
      } else {
        const res = await api.update(editing.id, body);
        // The server rewrites live faculty/department profiles on a rename;
        // say so, because it is not obvious that an edit here moves people.
        toast.success(res.data.data?.renamed
          ? `${labels.singular} renamed — profiles using it were updated.`
          : `${labels.singular} updated.`);
      }
      invalidateOrgUnits();
      setModalOpen(false);
      fetchUnits({ background: true });
    } catch (err) {
      setFormError(err.response?.data?.error || `Failed to save ${labels.singular.toLowerCase()}.`);
    } finally { setSaving(false); }
  };

  const toggleActive = async (unit) => {
    try {
      await api.toggleActive(unit);
      invalidateOrgUnits();
      toast.success(unit.is_active ? `${labels.singular} disabled.` : `${labels.singular} enabled.`);
      fetchUnits({ background: true });
    } catch (err) {
      toast.error(err.response?.data?.error || `Failed to update ${labels.singular.toLowerCase()}.`);
    }
  };

  const remove = async (unit) => {
    if (!(await confirm({ title: `Delete ${unit.name}?`, message: 'This permanently removes it. If it was ever used, disable it instead.', confirmText: 'Delete', danger: true }))) return;
    try {
      await api.remove(unit.id);
      invalidateOrgUnits();
      toast.success(`${labels.singular} deleted.`);
      fetchUnits({ background: true });
    } catch (err) {
      // A 409 here means records still reference the unit; the server's
      // message names them and says to disable it instead.
      toast.error(err.response?.data?.error || `Failed to delete ${labels.singular.toLowerCase()}.`);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <div>
          <h2 className="card__title" style={{ margin: 0 }}>{labels.title}</h2>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginTop: 4 }}>{labels.subtitle}</p>
        </div>
        <button className="btn btn--primary" onClick={openCreate} style={{ flexShrink: 0 }}>
          <i className="fas fa-plus" /> New {labels.singular}
        </button>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
            <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
          </div>
        ) : units.length === 0 ? (
          <div className="empty-state">
            <i className={`fas ${labels.icon} empty-state__icon`} />
            <h3 className="empty-state__title">No {labels.title.toLowerCase()} yet</h3>
            <p className="empty-state__body">{labels.empty}</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                  <th>{labels.singular}</th>
                  <th>Code</th>
                  <th>{kind === 'campus' ? 'Address' : kind === 'program' ? 'Department' : 'Campus'}</th>
                  {kind === 'school' && <th>Head</th>}
                  <th>Sort Order</th>
                  <th>Status</th>
                  <th style={{ paddingRight: 24 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {units.map((unit, i) => (
                  <tr key={unit.id} style={{ opacity: unit.is_active ? 1 : 0.55 }}>
                    {/* Sequential display number — not the database id */}
                    <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 30, height: 30, borderRadius: 8, flexShrink: 0,
                          background: 'var(--color-primary-light)', color: 'var(--color-primary)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          <i className={`fas ${labels.icon}`} style={{ fontSize: '0.8rem' }} />
                        </div>
                        <span style={{ fontWeight: 600 }}>{unit.name}</span>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{unit.code || '—'}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                      {kind === 'campus' ? (unit.address || '—')
                        : kind === 'program' ? (unit.department_name || '—')
                        : (unit.campus_name || 'University-wide')}
                    </td>
                    {kind === 'school' && (
                      <td style={{ fontSize: 'var(--text-sm)' }}>
                        {unit.head_name ? (
                          <>
                            <i className="fas fa-user-tie" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
                            <span style={{ fontWeight: 600 }}>{unit.head_name}</span>
                            {unit.head_academic_rank && (
                              <div style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                                {unit.head_academic_rank}
                              </div>
                            )}
                          </>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>Vacant</span>
                        )}
                      </td>
                    )}
                    <td style={{ fontVariantNumeric: 'tabular-nums' }}>{unit.sort_order}</td>
                    <td>
                      <span className={`badge ${unit.is_active ? 'badge--approved' : 'badge--rejected'}`}>
                        {unit.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td style={{ paddingRight: 24 }}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="btn btn--warning btn--icon btn--sm" title="Edit" onClick={() => openEdit(unit)}>
                          <i className="fas fa-pen" />
                        </button>
                        <button
                          className="btn btn--secondary btn--icon btn--sm"
                          title={unit.is_active ? 'Disable' : 'Enable'}
                          onClick={() => toggleActive(unit)}
                        >
                          <i className={`fas ${unit.is_active ? 'fa-ban' : 'fa-check'}`} />
                        </button>
                        <button
                          className="btn btn--danger btn--icon btn--sm"
                          title="Delete permanently"
                          onClick={() => remove(unit)}
                        >
                          <i className="fas fa-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={mode === 'create' ? `New ${labels.singular}` : `Edit ${labels.singular}`}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="org-unit-form" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (mode === 'create' ? 'Create' : 'Save Changes')}
          </button>
        </>}
      >
        <form id="org-unit-form" onSubmit={handleSubmit}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />

          <div className="form-group">
            <label className="form-label">Name *</label>
            <input className="form-input" value={form.name} onChange={upd('name')} required placeholder={labels.namePlaceholder} />
            {mode === 'edit' && kind === 'campus' && (
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 6 }}>
                Renaming updates every faculty profile and department currently set to
                &ldquo;{editing?.name}&rdquo;. Proposals already submitted keep the name they were filed with.
              </p>
            )}
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Code</label>
              <input className="form-input" value={form.code} onChange={upd('code')} placeholder="Optional short code" maxLength={20} />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Sort Order</label>
              <input type="number" className="form-input" value={form.sort_order} onChange={upd('sort_order')} min={0} />
            </div>
          </div>

          {kind === 'campus' && (
            <div className="form-group">
              <label className="form-label">Address</label>
              <input className="form-input" value={form.address} onChange={upd('address')} placeholder="Optional — shown for reference only" />
            </div>
          )}

          {kind === 'program' && (
            <div className="form-group">
              <label className="form-label">Department *</label>
              <select className="form-input" value={form.department_id} onChange={upd('department_id')} required>
                <option value="">Choose a department…</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}{d.college ? ` — ${d.college}` : ''}</option>
                ))}
              </select>
            </div>
          )}

          {kind === 'school' && (<>
            <div className="form-group">
              <label className="form-label">Home Campus</label>
              <select className="form-input" value={form.campus_id} onChange={upd('campus_id')}>
                <option value="">University-wide</option>
                {campuses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">School Head</label>
              <select className="form-input" value={form.head_faculty_id} onChange={upd('head_faculty_id')}>
                <option value="">Vacant — no head assigned</option>
                {facultyList.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.first_name} {f.last_name}{f.academic_rank ? ` — ${f.academic_rank}` : ''}
                  </option>
                ))}
              </select>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 6 }}>
                Shown as their designation in User Management and on their faculty profile.
              </p>
            </div>
          </>)}
        </form>
      </Modal>
    </div>
  );
}
