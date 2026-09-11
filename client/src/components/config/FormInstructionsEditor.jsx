import { useState, useEffect } from 'react';
import { siteSettingsApi } from '../../api/siteSettingsApi';
import { useToast } from '../ui/Toast.jsx';

/**
 * The numbered instruction lists shown on the two submission forms.
 *
 * Lifted out of pages/Settings.jsx so System Configuration and the Settings
 * tab render the same editor instead of two copies. It owns its own fetch and
 * save, so a host only has to drop it in.
 */

/* ── One editable, reorderable list ── */
function InstructionList({ label, items, onChange }) {
  const setAt = (i, val) => onChange(items.map((v, idx) => (idx === i ? val : v)));
  const removeAt = (i) => onChange(items.filter((_, idx) => idx !== i));
  const moveUp   = (i) => { if (i === 0) return; const a = [...items]; [a[i-1], a[i]] = [a[i], a[i-1]]; onChange(a); };
  const moveDown = (i) => { if (i === items.length - 1) return; const a = [...items]; [a[i], a[i+1]] = [a[i+1], a[i]]; onChange(a); };

  return (
    <div style={{ marginBottom: 'var(--space-5)' }}>
      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 'var(--space-3)' }}>{label}</div>
      {items.map((item, i) => (
        <div key={i} style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-2)', alignItems: 'flex-start' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', paddingTop: 10, minWidth: 20, textAlign: 'right', flexShrink: 0 }}>
            {i + 1}.
          </span>
          <textarea
            className="form-input"
            style={{ flex: 1, resize: 'vertical', minHeight: 60, fontSize: 'var(--text-sm)', lineHeight: 1.6 }}
            value={item}
            onChange={e => setAt(i, e.target.value)}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn--ghost btn--icon btn--sm"
              title="Move up"
              onClick={() => moveUp(i)}
              disabled={i === 0}
            >
              <i className="fas fa-chevron-up" />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--icon btn--sm"
              title="Move down"
              onClick={() => moveDown(i)}
              disabled={i === items.length - 1}
            >
              <i className="fas fa-chevron-down" />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--icon btn--sm"
              title="Remove item"
              style={{ color: 'var(--color-danger)' }}
              onClick={() => removeAt(i)}
            >
              <i className="fas fa-xmark" />
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        style={{ marginTop: 'var(--space-1)' }}
        onClick={() => onChange([...items, ''])}
      >
        <i className="fas fa-plus" /> Add item
      </button>
    </div>
  );
}

export default function FormInstructionsEditor() {
  const toast = useToast();
  const [proposal, setProposal] = useState([]);
  const [completePaper, setCompletePaper] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    siteSettingsApi.get()
      .then(res => {
        if (cancelled) return;
        setProposal(res.data.data?.form_instructions_proposal || []);
        setCompletePaper(res.data.data?.form_instructions_complete_paper || []);
      })
      .catch(() => { if (!cancelled) toast.error('Failed to load form instructions.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await siteSettingsApi.update({
        form_instructions_proposal: proposal,
        form_instructions_complete_paper: completePaper,
      });
      toast.success('Form instructions saved.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save instructions.');
    } finally { setSaving(false); }
  };

  if (loading) {
    return (
      <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
        <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
      </div>
    );
  }

  return (
    <>
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-5)' }}>
        Edit the numbered instruction lists displayed on the two submission forms.
        Changes take effect immediately for all users — no code change required.
      </p>

      <InstructionList
        label="EVSU R&D Proposal Submission — Instructions"
        items={proposal}
        onChange={setProposal}
      />

      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)', marginBottom: 'var(--space-5)' }}>
        <InstructionList
          label="EVSU In-House Review Submission — Instructions"
          items={completePaper}
          onChange={setCompletePaper}
        />
      </div>

      <button type="button" className="btn btn--primary" disabled={saving} onClick={handleSave}>
        {saving
          ? <><i className="fas fa-spinner fa-spin" /> Saving…</>
          : <><i className="fas fa-floppy-disk" /> Save Instructions</>}
      </button>
    </>
  );
}
