import { useState, useEffect, useCallback, useRef } from 'react';
import { rubricsApi } from '../../api/rubricsApi';
import { useToast } from '../ui/Toast.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import { reportRefreshError } from '../../utils/backgroundRefresh.js';
import { SUBMISSION_TYPES } from '../../utils/constants.js';

/**
 * RubricEditor
 * Administers the scored evaluation instruments.
 *
 * Two rules the UI has to make visible rather than just enforce:
 *  - Weights are percentages of the whole instrument and must total exactly
 *    100 before it can be activated. The running sum is shown at all times.
 *  - A rubric already scored against is frozen. Editing it would rewrite the
 *    meaning of scores already recorded, so the only way forward is Clone,
 *    which forks the next version.
 */
export default function RubricEditor() {
  const toast = useToast();
  const [type, setType] = useState('proposal');
  const [rubrics, setRubrics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);   // { id, name, criteria[], in_use }
  const [saving, setSaving] = useState(false);
  const [confirmActivate, setConfirmActivate] = useState(null);

  // A ref, not a dependency: the toast API is rebuilt whenever a toast shows,
  // which would otherwise re-run the effect below and reload the list.
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const load = useCallback(({ background = false } = {}) => {
    if (!background) setLoading(true);
    rubricsApi.list(type)
      .then(r => setRubrics(r.data.rubrics || []))
      .catch(e => {
        // A refresh after a save keeps the rubrics on screen.
        if (background) reportRefreshError(toastRef.current, e);
        else toastRef.current.error('Could not load the rubrics.');
      })
      .finally(() => setLoading(false));
  }, [type]);

  useEffect(() => { load(); }, [load]);

  const sum = editing
    ? Math.round(editing.criteria.reduce((s, c) => s + (Number(c.weight) || 0), 0) * 100) / 100
    : 0;

  const updCriterion = (i, key, value) =>
    setEditing(e => ({
      ...e,
      criteria: e.criteria.map((c, idx) => (idx === i ? { ...c, [key]: value } : c)),
    }));

  const addCriterion = () =>
    setEditing(e => ({ ...e, criteria: [...e.criteria, { label: '', description: '', weight: '', max_score: 5 }] }));

  const removeCriterion = (i) =>
    setEditing(e => ({ ...e, criteria: e.criteria.filter((_, idx) => idx !== i) }));

  const startNew = () => setEditing({
    id: null,
    name: `${SUBMISSION_TYPES[type]} Instrument`,
    criteria: [{ label: '', description: '', weight: '', max_score: 5 }],
    in_use: false,
  });

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        name: editing.name,
        submission_type: type,
        criteria: editing.criteria.map(c => ({
          label: c.label,
          description: c.description || null,
          weight: Number(c.weight),
          max_score: Number(c.max_score),
        })),
      };
      if (editing.id) await rubricsApi.update(editing.id, payload);
      else            await rubricsApi.create(payload);
      toast.success('Rubric saved as a draft.');
      setEditing(null);
      load({ background: true });
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not save the rubric.');
    } finally { setSaving(false); }
  };

  const activate = async (id) => {
    try {
      await rubricsApi.activate(id);
      toast.success('Rubric activated.');
      load({ background: true });
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not activate the rubric.');
    }
  };

  const deactivate = async (id) => {
    try {
      await rubricsApi.deactivate(id);
      toast.success('Rubric deactivated. This submission type now has no score sheet.');
      load({ background: true });
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not deactivate the rubric.');
    }
  };

  const clone = async (id) => {
    try {
      const { data } = await rubricsApi.clone(id);
      toast.success(data.message);
      load({ background: true });
    } catch (e) {
      toast.error(e.response?.data?.error || 'Could not clone the rubric.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>

      <div className="form-group" style={{ margin: 0 }}>
        <label className="form-label">Submission type</label>
        <select className="form-input" value={type} onChange={e => { setType(e.target.value); setEditing(null); }} style={{ width: '100%' }}>
          {Object.entries(SUBMISSION_TYPES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <span className="form-hint">
          Each submission type has at most one active instrument. With none active, the chair
          decides without a score sheet.
        </span>
      </div>

      {loading ? (
        <div className="spinner" style={{ margin: '24px auto' }} />
      ) : editing ? (
        /* ── Editor ── */
        <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">Instrument name</label>
            <input
              className="form-input"
              value={editing.name}
              onChange={e => setEditing(x => ({ ...x, name: e.target.value }))}
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {editing.criteria.map((c, i) => (
              <div key={i} style={{
                padding: 'var(--space-3)', border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)',
              }}>
                <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <input
                    className="form-input"
                    value={c.label}
                    onChange={e => updCriterion(i, 'label', e.target.value)}
                    placeholder="Criterion"
                    style={{ flex: 1, minWidth: '12rem' }}
                  />
                  <input
                    className="form-input" type="number" min="0.01" step="0.01"
                    value={c.weight}
                    onChange={e => updCriterion(i, 'weight', e.target.value)}
                    placeholder="Weight"
                    style={{ width: '6rem', textAlign: 'right' }}
                  />
                  <span style={{ alignSelf: 'center', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>%</span>
                  <input
                    className="form-input" type="number" min="1" max="100"
                    value={c.max_score}
                    onChange={e => updCriterion(i, 'max_score', e.target.value)}
                    style={{ width: '5rem', textAlign: 'right' }}
                    title="Maximum score for this criterion"
                  />
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    style={{ color: 'var(--color-danger)' }}
                    onClick={() => removeCriterion(i)}
                    title="Remove criterion"
                  >
                    <i className="fas fa-times" />
                  </button>
                </div>
                <input
                  className="form-input"
                  value={c.description || ''}
                  onChange={e => updCriterion(i, 'description', e.target.value)}
                  placeholder="Scoring guide shown to the reviewer (optional)"
                  style={{ width: '100%', fontSize: 'var(--text-sm)' }}
                />
              </div>
            ))}
          </div>

          <button type="button" className="btn btn--ghost btn--sm" onClick={addCriterion} style={{ alignSelf: 'flex-start' }}>
            <i className="fas fa-plus" /> Add criterion
          </button>

          {/* The activation gate, stated before it is hit */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: 'var(--space-3)', borderRadius: 'var(--radius-md)',
            background: sum === 100 ? 'var(--color-success-light)' : 'var(--color-warning-light)',
            color: sum === 100 ? 'var(--color-success)' : 'var(--color-warning)',
            fontWeight: 600, fontSize: 'var(--text-sm)',
          }}>
            <span>Weights total</span>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
              {sum}% {sum === 100 ? '· ready to activate' : '· must be 100% to activate'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            <button className="btn btn--primary" onClick={save} disabled={saving}>
              {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-floppy-disk" /> Save draft</>}
            </button>
            <button className="btn btn--ghost" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        /* ── List ── */
        <>
          {rubrics.length === 0 && (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              No instrument exists for this submission type yet.
            </p>
          )}

          {rubrics.map(r => (
            <div key={r.id} className="card" style={{ padding: 'var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '12rem' }}>
                  <div style={{ fontWeight: 600 }}>
                    {r.name}
                    <span style={{ marginLeft: 8, fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 500 }}>
                      v{r.version}
                    </span>
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                    {r.criteria.length} criteria · weights total {r.weight_sum}%
                    {r.in_use && ' · already scored against'}
                  </div>
                </div>
                <span style={{
                  fontSize: 'var(--text-xs)', fontWeight: 700, padding: '3px 10px',
                  borderRadius: 'var(--radius-full)',
                  color: r.is_active ? 'var(--color-success)' : 'var(--text-muted)',
                  background: r.is_active ? 'var(--color-success-light)' : 'var(--border-color-subtle)',
                }}>
                  {r.is_active ? 'ACTIVE' : 'DRAFT'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-2)', marginTop: 'var(--space-3)', flexWrap: 'wrap' }}>
                {r.in_use ? (
                  <button className="btn btn--ghost btn--sm" onClick={() => clone(r.id)} title="This rubric has scores against it and cannot be edited">
                    <i className="fas fa-copy" /> Clone to new version
                  </button>
                ) : (
                  <button
                    className="btn btn--ghost btn--sm"
                    onClick={() => setEditing({
                      id: r.id,
                      name: r.name,
                      criteria: r.criteria.map(c => ({ ...c, weight: String(c.weight) })),
                      in_use: r.in_use,
                    })}
                  >
                    <i className="fas fa-pen" /> Edit
                  </button>
                )}
                {r.is_active ? (
                  <button className="btn btn--ghost btn--sm" onClick={() => deactivate(r.id)}>
                    <i className="fas fa-power-off" /> Deactivate
                  </button>
                ) : (
                  <button
                    className="btn btn--outline btn--sm"
                    disabled={r.weight_sum !== 100}
                    title={r.weight_sum !== 100 ? `Weights total ${r.weight_sum}% — must be 100%` : undefined}
                    onClick={() => setConfirmActivate(r)}
                  >
                    <i className="fas fa-circle-check" /> Activate
                  </button>
                )}
              </div>
            </div>
          ))}

          <button className="btn btn--ghost btn--sm" onClick={startNew} style={{ alignSelf: 'flex-start' }}>
            <i className="fas fa-plus" /> New instrument
          </button>
        </>
      )}

      <ConfirmDialog
        open={!!confirmActivate}
        onClose={() => setConfirmActivate(null)}
        onConfirm={() => { activate(confirmActivate.id); setConfirmActivate(null); }}
        title="Activate this instrument?"
        message={confirmActivate
          ? `Every ${SUBMISSION_TYPES[type]} reviewed from now on will be scored against "${confirmActivate.name}" v${confirmActivate.version}. Any currently active instrument for this type is stood down.`
          : ''}
        confirmText="Activate"
      />
    </div>
  );
}
