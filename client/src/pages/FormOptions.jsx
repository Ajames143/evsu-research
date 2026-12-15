import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { formOptionsApi } from '../api/formOptionsApi';
import { useToast } from '../components/ui/Toast.jsx';
import Modal from '../components/ui/Modal.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { reportRefreshError } from '../utils/backgroundRefresh.js';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';

/**
 * Admin screen for the two submission forms' classification sections.
 *
 * These were hard-coded arrays in utils/constants.js (and, for the In-House
 * Review form, in ProposalCreate.jsx itself) until migrations 044 and 054 —
 * adding an EVSU priority agenda item or filling in a missing SDG target
 * meant a code change. They are rows now, scoped by form_type so the R&D
 * Proposal Submission Form and the In-House Review Submission Form each have
 * their own independently-editable catalogue — editing one never touches the
 * other, so there is no ambiguity about which form an admin's change affects.
 *
 * Retiring an option deactivates it rather than deleting it: the proposals
 * that already picked it keep showing it, but the submission form stops
 * offering it.
 */

// The two submission forms, each with its own catalogue (form_type in the
// form_options table). The R&D Proposal form additionally has an SDG
// drill-down (goal -> target -> indicator), rendered separately below.
const SUBMISSION_FORMS = [
  { value: 'proposal', label: 'EVSU R&D Proposal Submission Form' },
  { value: 'complete_paper', label: 'EVSU In-House Review Submission Form' },
];

// The flat (non-nested) sections each form's catalogue offers.
const FLAT_SECTIONS_BY_FORM = {
  proposal: [
    { key: 'cluster', title: 'Cluster', blurb: 'Research clusters a paper can belong to.' },
    { key: 'priority_agenda', title: 'Priority Agenda', blurb: 'EVSU priority research agenda items.' },
    { key: 'socioeconomic_objective', title: 'Socioeconomic Objective', blurb: 'DOST Survey socioeconomic objective classifications.' },
  ],
  complete_paper: [
    { key: 'type_of_research', title: 'Type of Research', blurb: 'DOST Survey type-of-research classifications.' },
    { key: 'cluster', title: 'Cluster', blurb: 'Research clusters a paper can belong to.' },
    { key: 'socioeconomic_objective', title: 'Socioeconomic Objective', blurb: 'DOST Survey socioeconomic objective classifications.' },
  ],
};

const emptyForm = { list_key: '', code: '', label: '', parent_id: '', sort_order: '' };

export default function FormOptions() {
  const toast = useToast();
  const [lists, setLists] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedForm, setSelectedForm] = useState('proposal');

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState('create');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Which SDG goals/targets are expanded. The full drill-down is 17 goals
  // deep before any targets, so it opens collapsed.
  const [expanded, setExpanded] = useState([]);

  // Permanent delete — confirmed first since, unlike deactivating, it can't
  // be undone from this screen.
  const [confirmDelete, setConfirmDelete] = useState(null);   // the option row
  const [deleting, setDeleting] = useState(false);

  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchOptions = useCallback(({ background = false } = {}) => {
    if (!background) setLoading(true);
    formOptionsApi.list(selectedForm, true)
      .then(r => setLists(r.data.data?.lists || null))
      .catch(e => {
        // A refresh after a save keeps the rows on screen and reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else setError(e.response?.data?.error || 'Failed to load form options.');
      })
      .finally(() => setLoading(false));
  }, [selectedForm]);

  useEffect(() => { fetchOptions(); }, [fetchOptions]);
  useEffect(() => { document.title = 'Submission Form Options | EVSU RMEIMS'; }, []);

  const flatSections = FLAT_SECTIONS_BY_FORM[selectedForm];

  const goals = useMemo(() => lists?.sdg_goal || [], [lists]);
  const targets = useMemo(() => lists?.sdg_target || [], [lists]);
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
      list_key: option.list_key,
      code: option.code || '',
      label: option.label,
      parent_id: option.parent_id ? String(option.parent_id) : '',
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
      // Locked to whichever form's tab is open on create, and left off on
      // edit — an option's form is not editable, same as its list_key.
      ...(mode === 'create' ? { form_type: selectedForm } : {}),
      code: form.code.trim() || null,
      label: form.label.trim(),
      parent_id: form.parent_id ? Number(form.parent_id) : null,
    };
    if (form.sort_order !== '') payload.sort_order = Number(form.sort_order);

    try {
      if (mode === 'create') {
        await formOptionsApi.create(payload);
        toast.success('Option added.');
      } else {
        await formOptionsApi.update(editingId, payload);
        toast.success('Option updated.');
      }
      setModalOpen(false);
      fetchOptions({ background: true });
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save option.');
    } finally { setSaving(false); }
  };

  const toggleActive = async (option) => {
    try {
      if (option.is_active) {
        // DELETE deactivates the option and everything nested under it, so
        // the drill-down never offers a child of a hidden parent.
        await formOptionsApi.remove(option.id);
        toast.success('Option deactivated.');
      } else {
        await formOptionsApi.reactivate(option.id);
        toast.success('Option reactivated.');
      }
      fetchOptions({ background: true });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update option.');
    }
  };

  // Permanent delete — the server refuses this once anything has selected
  // the option, so the only failure mode here is that conflict message.
  const handleHardDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await formOptionsApi.hardDelete(confirmDelete.id);
      toast.success('Option permanently deleted.');
      fetchOptions({ background: true });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete option.');
    } finally {
      setDeleting(false);
      setConfirmDelete(null);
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
            {selectedForm === 'proposal'
              ? 'Edit the choices the EVSU R&D Proposal Submission Form offers for Sustainable Development Goal, Cluster, Priority Agenda and Socioeconomic Objective. Every section accepts more than one answer.'
              : 'Edit the choices the EVSU In-House Review Submission Form offers for the URDEA agenda, Type of Research, Cluster and Socioeconomic Objective.'}
            {' '}This catalogue is separate from the other form's — changes here only affect{' '}
            <strong>{SUBMISSION_FORMS.find(f => f.value === selectedForm)?.label}</strong>.
          </p>
        </div>
        <div className="content__actions">
          <div className="form-group" style={{ marginBottom: 0, minWidth: 280 }}>
            <label className="form-label" htmlFor="submission-form-select">Submission Form Options</label>
            <select
              id="submission-form-select"
              className="form-input"
              value={selectedForm}
              onChange={e => setSelectedForm(e.target.value)}
            >
              {SUBMISSION_FORMS.map(f => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {/* The only nested list: each agenda holds targets, each target holds
            indicators. On the R&D Proposal form it is the Sustainable
            Development Goal section; on the In-House Review form, the URDEA
            agenda (the SDGs plus Waray Culture and the Arts) — migration 093. */}
      {(
        <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)' }}>
          <SectionHeader
            title={selectedForm === 'proposal'
              ? 'Sustainable Development Goal'
              : 'University Research and Development and Extension Agenda (URDEA)'}
            blurb={selectedForm === 'proposal'
              ? 'Goals, and the targets and indicators nested under each.'
              : 'The agendas complete papers are tagged against, with the targets and indicators under each. Waray Culture and the Arts has no targets yet — add them here.'}
            onAdd={() => openCreate('sdg_goal')}
            addLabel={selectedForm === 'proposal' ? 'New Goal' : 'New Agenda'}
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
                  onDelete={() => setConfirmDelete(goal)}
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
                            onDelete={() => setConfirmDelete(target)}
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
                                      onDelete={() => setConfirmDelete(indicator)}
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
      )}

      {flatSections.map(section => (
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
                onDelete={() => setConfirmDelete(option)}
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
              maxLength={1000}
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

      <ConfirmDialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleHardDelete}
        title="Permanently delete this option?"
        message={confirmDelete
          ? `"${confirmDelete.label}" will be removed for good, along with any targets or indicators nested under it. This cannot be undone — if a submission has already selected it, the server will refuse and you should deactivate it instead.`
          : ''}
        confirmText="Delete"
        loading={deleting}
        danger
      />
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
  type_of_research: 'Type of Research',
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
function OptionRow({ option, prefix, leading, meta, onEdit, onToggleActive, onDelete }) {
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
        <button className="btn btn--warning btn--icon btn--sm" title="Edit" onClick={onEdit}>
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
        <button
          className="btn btn--danger btn--icon btn--sm"
          title="Delete permanently"
          onClick={onDelete}
        >
          <i className="fas fa-trash" />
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
