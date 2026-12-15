import { useState, useEffect, useCallback, useRef } from 'react';
import { categoriesApi } from '../api/categoriesApi';
import { useToast } from '../components/ui/Toast.jsx';
import Modal from '../components/ui/Modal.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { reportRefreshError } from '../utils/backgroundRefresh.js';
import { rowNumber } from '../utils/helpers.js';

const emptyForm = { name: '', description: '', color: '#8B1218', icon: 'fa-folder', sort_order: 0 };

export default function Categories() {
  const toast = useToast();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState('create');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchCategories = useCallback(({ background = false } = {}) => {
    if (!background) setLoading(true);
    categoriesApi.list(true)
      .then(r => setCategories(r.data.data?.categories || []))
      .catch(e => {
        // A refresh after a save keeps the rows on screen and reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else setError(e.response?.data?.error || 'Failed to load categories.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchCategories(); }, [fetchCategories]);
  useEffect(() => { document.title = 'Categories | EVSU RMEIMS'; }, []);

  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const openCreate = () => {
    setMode('create');
    setEditingId(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (cat) => {
    setMode('edit');
    setEditingId(cat.id);
    setForm({
      name: cat.name, description: cat.description || '',
      color: cat.color || '#8B1218', icon: cat.icon || 'fa-folder',
      sort_order: cat.sort_order || 0,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) { setFormError('Category name is required.'); return; }
    setSaving(true);
    try {
      if (mode === 'create') {
        await categoriesApi.create(form);
        toast.success('Category created.');
      } else {
        await categoriesApi.update(editingId, form);
        toast.success('Category updated.');
      }
      setModalOpen(false);
      fetchCategories({ background: true });
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save category.');
    } finally { setSaving(false); }
  };

  const toggleActive = async (cat) => {
    try {
      await categoriesApi.toggleActive(cat);
      toast.success(cat.is_active ? 'Category disabled.' : 'Category enabled.');
      fetchCategories({ background: true });
    } catch {
      toast.error('Failed to update category.');
    }
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Research Categories</h1>
          <p className="content__subtitle">Manage the tags faculty can attach to their proposals.</p>
        </div>
        <div className="content__actions">
          <button className="btn btn--primary" onClick={openCreate}>
            <i className="fas fa-plus" /> New Category
          </button>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
            <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
          </div>
        ) : categories.length === 0 ? (
          <div className="empty-state">
            <i className="fas fa-tags empty-state__icon" />
            <h3 className="empty-state__title">No categories yet</h3>
            <p className="empty-state__body">Create the first research category so faculty can start tagging proposals.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="table">
            <thead>
              <tr>
                <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                <th>Category</th>
                <th>Description</th>
                <th>Sort Order</th>
                <th>Status</th>
                <th style={{ paddingRight: 24 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat, i) => (
                <tr key={cat.id} style={{ opacity: cat.is_active ? 1 : 0.55 }}>
                  {/* Sequential display number — not the database id */}
                  <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 30, height: 30, borderRadius: 8, flexShrink: 0,
                        background: `${cat.color}22`, color: cat.color,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}>
                        <i className={`fas ${cat.icon}`} style={{ fontSize: '0.8rem' }} />
                      </div>
                      <span style={{ fontWeight: 600 }}>{cat.name}</span>
                    </div>
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{cat.description || '—'}</td>
                  <td style={{ fontVariantNumeric: 'tabular-nums' }}>{cat.sort_order}</td>
                  <td>
                    <span className={`badge ${cat.is_active ? 'badge--approved' : 'badge--rejected'}`}>
                      {cat.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td style={{ paddingRight: 24 }}>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn--warning btn--icon btn--sm" title="Edit" onClick={() => openEdit(cat)}>
                        <i className="fas fa-pen" />
                      </button>
                      <button
                        className="btn btn--secondary btn--icon btn--sm"
                        title={cat.is_active ? 'Disable' : 'Enable'}
                        onClick={() => toggleActive(cat)}
                      >
                        <i className={`fas ${cat.is_active ? 'fa-ban' : 'fa-check'}`} />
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
        title={mode === 'create' ? 'New Category' : 'Edit Category'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="category-form" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (mode === 'create' ? 'Create' : 'Save Changes')}
          </button>
        </>}
      >
        <form id="category-form" onSubmit={handleSubmit}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />

          <div className="form-group">
            <label className="form-label">Name *</label>
            <input className="form-input" value={form.name} onChange={upd('name')} required placeholder="e.g. Applied Sciences" />
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <input className="form-input" value={form.description} onChange={upd('description')} placeholder="Optional short description" />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Color</label>
              <input type="color" className="form-input" value={form.color} onChange={upd('color')} style={{ height: 40, padding: 4 }} />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Icon (FontAwesome class)</label>
              <input className="form-input" value={form.icon} onChange={upd('icon')} placeholder="fa-flask" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Sort Order</label>
              <input type="number" className="form-input" value={form.sort_order} onChange={upd('sort_order')} />
            </div>
          </div>

          {form.name && (
            <div style={{ marginTop: 4 }}>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Preview</span>
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '5px 12px', borderRadius: 20,
                border: `2px solid ${form.color}`, background: `${form.color}22`, color: form.color,
                fontWeight: 600, fontSize: 'var(--text-xs)',
              }}>
                <i className={`fas ${form.icon || 'fa-folder'}`} style={{ fontSize: '0.7rem' }} />
                {form.name}
              </span>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
