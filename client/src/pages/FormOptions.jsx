import { useState, useEffect, useCallback, useMemo } from 'react';
import api from '../api/axios.js';
import { useToast } from '../components/ui/Toast.jsx';
import Modal from '../components/ui/Modal.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';

/**
 * Admin screen for the submission form's four classification sections.
 *
 * These were hard-coded arrays in utils/constants.js until migration 044 —
 * adding an EVSU priority agenda item or filling in a missing SDG target
 * meant a code change. They are rows now, and this is where they are edited.
 *
 * Retiring an option deactivates it rather than deleting it: the proposals
 * that already picked it keep showing it, but the submission form stops
 * offering it.
 */

// The three flat lists, plus the SDG drill-down which is handled separately
// because its rows nest (goal -> target -> indicator).
const FLAT_SECTIONS = [
  { key: 'cluster',                 title: 'Cluster',                  blurb: 'Research clusters a paper can belong to.' },
  { key: 'priority_agenda',         title: 'Priority Agenda',          blurb: 'EVSU priority research agenda items.' },
  { key: 'socioeconomic_objective', title: 'Socioeconomic Objective',  blurb: 'DOST Survey socioeconomic objective classifications.' },
];

const emptyForm = { list_key: '', code: '', label: '', parent_id: '', sort_order: '' };

export default function FormOptions() {
  const toast = useToast();
  const [lists, setLists] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState('create');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Which SDG goals/targets are expanded. The full drill-down is 17 goals
  // deep before any targets, so it opens collapsed.
  const [expanded, setExpanded] = useState([]);

  const fetchOptions = useCallback(() => {
    setLoading(true);
    api.get('/form-options?all=1')
      .then(r => setLists(r.data.data?.lists || null))
      .catch(e => setError(e.response?.data?.error || 'Failed to load form options.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchOptions(); }, [fetchOptions]);
  useEffect(() => { document.title = 'Submission Form Options | EVSU RMEIMS'; }, []);

  const goals      = useMemo(() => lists?.sdg_goal || [], [lists]);
  const targets    = useMemo(() => lists?.sdg_target || [], [lists]);
  const indicators = useMemo(() => lists?.sdg_indicator || [], [lists]);

  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const toggleExpanded = (id) => setExpanded(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]);

  const openCreate = (listKey, parentId = '') => {
    setMode('create');
    setEditingId(null);
    setForm({ ...emptyForm, list_key: listKey, parent_id: parentId ? String(parentId) : '' });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (option) => {
    setMode('edit');
    setEditingId(option.id);
    setForm({
      list_key:   option.list_key,
      code:       option.code || '',
      label:      option.label,
      parent_id:  option.parent_id ? String(option.parent_id) : '',
      sort_order: option.sort_order ?? '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.label.trim()) { setFormError('Option label is required.'); return; }
    setSaving(true);

    // sort_order is left off entirely when blank so the server appends the
    // new option to the end of its list rather than dropping it at 0.
    const payload = {
      list_key: form.list_key,
      code: form.code.trim() || null,
      label: form.label.trim(),
      parent_id: form.parent_id ? Number(form.parent_id) : null,
    };
    if (form.sort_order !== '') payload.sort_order = Number(form.sort_order);

    try {
      if (mode === 'create') {
        await api.post('/form-options', payload);
        toast.success('Option added.');
      } else {
        await api.put(`/form-options/${editingId}`, payload);
        toast.success('Option updated.');
      }
      setModalOpen(false);
      fetchOptions();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save option.');
    } finally { setSaving(false); }
  };

  const toggleActive = async (option) => {
    try {
      if (option.is_active) {
        // DELETE deactivates the option and everything nested under it, so
        // the drill-down never offers a child of a hidden parent.
        await api.delete(`/form-options/${option.id}`);
        toast.success('Option deactivated.');
      } else {
        await api.put(`/form-options/${option.id}`, { is_active: 1 });
        toast.success('Option reactivated.');
      }
      fetchOptions();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update option.');
    }
  };

  if (loading) {
    return (
      <div className="content animate-in">
        <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
          <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
        </div>
      </div>
    );
  }

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Submission Form Options</h1>
          <p className="content__subtitle">
            Edit the choices the EVSU R&amp;D Proposal Submission form offers for Sustainable Development Goal,
            Cluster, Priority Agenda and Socioeconomic Objective. Every section accepts more than one answer.
          </p>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {/* Sustainable Development Goal — the only nested list: each goal holds
            targets, each target holds indicators. */}
      <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)' }}>
        <SectionHeader
          title="Sustainable Development Goal"
          blurb="Goals, and the targets and indicators nested under each. Only SDG 1 shipped with its targets filled in — add the rest here."
          onAdd={() => openCreate('sdg_goal')}
          addLabel="New Goal"
        />

        {goals.length === 0 ? (
          <EmptyRow text="No goals configured yet." />
        ) : goals.map(goal => {
          const goalTargets = targets.filter(t => t.parent_id === goal.id);
          const open = expanded.includes(goal.id);
          return (
            <div key={goal.id} style={{ borderTop: '1px solid var(--border-color-subtle)', padding: 'var(--space-3) 0' }}>
              <OptionRow
                option={goal}
                prefix={goal.code ? `SDG ${goal.code}` : ''}
                onEdit={() => openEdit(goal)}
                onToggleActive={() => toggleActive(goal)}
                leading={
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    title={open ? 'Collapse' : 'Expand'}
                    onClick={() => toggleExpanded(goal.id)}
                  >
                    <i className={`fas ${open ? 'fa-chevron-down' : 'fa-chevron-right'}`} />
                  </button>
                }
                meta={`${goalTargets.length} target${goalTargets.length === 1 ? '' : 's'}`}
              />

              {open && (
                <div style={{ marginLeft: 'var(--space-6)', marginTop: 'var(--space-2)', paddingLeft: 'var(--space-4)', borderLeft: '2px solid var(--border-color-subtle)' }}>
                  <button className="btn btn--ghost btn--sm" onClick={() => openCreate('sdg_target', goal.id)}>
                    <i className="fas fa-plus" /> Add target to SDG {goal.code}
                  </button>

                  {goalTargets.length === 0 ? (
                    <EmptyRow text="No targets for this goal yet." />
                  ) : goalTargets.map(target => {
                    const targetIndicators = indicators.filter(i => i.parent_id === target.id);
                    const targetOpen = expanded.includes(target.id);
                    return (
                      <div key={target.id} style={{ marginTop: 'var(--space-3)' }}>
                        <OptionRow
                          option={target}
                          prefix={target.code}
                          onEdit={() => openEdit(target)}
                          onToggleActive={() => toggleActive(target)}
                          leading={
                            <button
                              type="button"
                              className="btn btn--ghost btn--icon btn--sm"
                              title={targetOpen ? 'Collapse' : 'Expand'}
                              onClick={() => toggleExpanded(target.id)}
                            >
                              <i className={`fas ${targetOpen ? 'fa-chevron-down' : 'fa-chevron-right'}`} />
                            </button>
                          }
                          meta={`${targetIndicators.length} indicator${targetIndicators.length === 1 ? '' : 's'}`}
                        />

                        {targetOpen && (
                          <div style={{ marginLeft: 'var(--space-6)', marginTop: 'var(--space-2)', paddingLeft: 'var(--space-4)', borderLeft: '2px solid var(--border-color-subtle)' }}>
                            <button className="btn btn--ghost btn--sm" onClick={() => openCreate('sdg_indicator', target.id)}>
                              <i className="fas fa-plus" /> Add indicator to {target.code}
                            </button>
                            {targetIndicators.length === 0
                              ? <EmptyRow text="No indicators for this target yet." />
                              : targetIndicators.map(indicator => (
                                <div key={indicator.id} style={{ marginTop: 'var(--space-2)' }}>
                                  <OptionRow
                                    option={indicator}
                                    prefix={indicator.code}
                                    onEdit={() => openEdit(indicator)}
                                    onToggleActive={() => toggleActive(indicator)}
                                  />
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {FLAT_SECTIONS.map(section => (
        <div key={section.key} className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)' }}>
          <SectionHeader
            title={section.title}
            blurb={section.blurb}
            onAdd={() => openCreate(section.key)}
            addLabel="New Option"
          />
          {(lists?.[section.key] || []).length === 0 ? (
            <EmptyRow text={`No ${section.title.toLowerCase()} options configured yet.`} />
          ) : lists[section.key].map(option => (
            <div key={option.id} style={{ borderTop: '1px solid var(--border-color-subtle)', padding: 'var(--space-3) 0' }}>
              <OptionRow
                option={option}
                onEdit={() => openEdit(option)}
                onToggleActive={() => toggleActive(option)}
              />
            </div>
          ))}
        </div>
      ))}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={mode === 'create' ? 'New Option' : 'Edit Option'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="form-option-form" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (mode === 'create' ? 'Add' : 'Save Changes')}
          </button>
        </>}
      >
        <form id="form-option-form" onSubmit={handleSubmit}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />

          <div className="form-group">
            <label className="form-label">Label *</label>
            <textarea
              className="form-input form-textarea"
              rows={3}
              value={form.label}
              onChange={upd('label')}
              required
              maxLength={500}
              placeholder="The wording faculty will see on the submission form"
            />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">
                Code {form.list_key.startsWith('sdg') ? '*' : <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>}
              </label>
              <input
                className="form-input"
                value={form.code}
                onChange={upd('code')}
                maxLength={20}
                placeholder={form.list_key === 'sdg_goal' ? '1' : form.list_key === 'sdg_target' ? '1.1' : form.list_key === 'sdg_indicator' ? '1.1.1' : '—'}
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Sort Order <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
              <input type="number" className="form-input" value={form.sort_order} onChange={upd('sort_order')} placeholder="Appended to the end" />
            </div>
          </div>

          {/* list_key and parent_id are set by which "add" button was pressed
                and are not editable — moving an option to another list would
                strand the proposals already linked to it. */}
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            Adding to: <strong>{LIST_TITLES[form.list_key] || form.list_key}</strong>
            {form.parent_id ? ` · under ${parentLabel(form.parent_id, goals, targets)}` : ''}
          </p>
        </form>
      </Modal>
    </div>
  );
}

const LIST_TITLES = {
  sdg_goal: 'Sustainable Development Goal',
  sdg_target: 'SDG Target',
  sdg_indicator: 'SDG Indicator',
  cluster: 'Cluster',
  priority_agenda: 'Priority Agenda',
  socioeconomic_objective: 'Socioeconomic Objective',
};

function parentLabel(parentId, goals, targets) {
  const id = Number(parentId);
  const parent = goals.find(g => g.id === id) || targets.find(t => t.id === id);
  if (!parent) return 'its parent';
  return parent.code ? `${parent.code} ${parent.label}` : parent.label;
}

function SectionHeader({ title, blurb, onAdd, addLabel }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-4)', marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
      <div>
        <h3 className="card__title" style={{ marginBottom: 4 }}>{title}</h3>
        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{blurb}</p>
      </div>
      <button className="btn btn--primary btn--sm" onClick={onAdd}>
        <i className="fas fa-plus" /> {addLabel}
      </button>
    </div>
  );
}

// One editable option. Deactivated rows stay visible but dimmed — they are
// still attached to whatever proposals picked them before they were retired.
function OptionRow({ option, prefix, leading, meta, onEdit, onToggleActive }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', opacity: option.is_active ? 1 : 0.55 }}>
      {leading}
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 'var(--text-sm)' }}>
          {prefix ? <strong style={{ marginRight: 6 }}>{prefix}</strong> : null}
          {option.label}
        </span>
        <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 2, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
          {meta ? <span>{meta}</span> : null}
          {!option.is_active ? <span className="badge badge--rejected">Disabled</span> : null}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
        <button className="btn btn--ghost btn--icon btn--sm" title="Edit" onClick={onEdit}>
          <i className="fas fa-pen" />
        </button>
        <button
          className="btn btn--ghost btn--icon btn--sm"
          title={option.is_active ? 'Deactivate' : 'Reactivate'}
          style={{ color: option.is_active ? 'var(--color-danger)' : 'var(--color-success)' }}
          onClick={onToggleActive}
        >
          <i className={`fas ${option.is_active ? 'fa-ban' : 'fa-check'}`} />
        </button>
      </div>
    </div>
  );
}

function EmptyRow({ text }) {
  return (
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic', padding: 'var(--space-3) 0' }}>
      {text}
    </p>
  );
}
