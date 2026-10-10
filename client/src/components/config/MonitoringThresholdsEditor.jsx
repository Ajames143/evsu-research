import { useState, useEffect } from 'react';
import { useFetch } from '../../hooks/useFetch.js';
import api from '../../api/axios.js';
import { useToast } from '../ui/Toast.jsx';
import LoadError from '../ui/LoadError.jsx';

/**
 * Monitoring Rules — the day thresholds the Needs Attention queue flags
 * records against. Stored in system settings; blank-free and whole days only.
 */
export default function MonitoringThresholdsEditor() {
  const toast = useToast();
  const { data, loading, error, refetch } = useFetch('/monitoring/thresholds');
  const rows = data?.data || [];
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValues(Object.fromEntries(rows.map(r => [r.name, String(r.value)])));
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/monitoring/thresholds', Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v)])));
      toast.success('Monitoring thresholds saved.');
      refetch();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save the thresholds.');
    } finally { setSaving(false); }
  };

  return (
    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <h2 className="card__title" style={{ marginTop: 0 }}>Monitoring Rules</h2>
      <p className="form-hint" style={{ marginBottom: 'var(--space-5)' }}>
        How long a record may wait before it appears on Needs Attention.
      </p>
      {loading && <div className="spinner spinner--md" />}
      {error && <LoadError message={error} onRetry={refetch} />}
      {!loading && !error && (
        <form onSubmit={save}>
          {rows.map(r => (
            <div key={r.name} className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', justifyContent: 'space-between' }}>
              <label className="form-label" htmlFor={`threshold-${r.name}`} style={{ margin: 0, flex: 1 }}>
                {r.description}
                <span className="form-hint" style={{ display: 'block' }}>Default {r.default} days</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <input
                  id={`threshold-${r.name}`}
                  type="number" min={1} max={3650} step={1} required
                  className="form-input" style={{ width: '6rem' }}
                  value={values[r.name] ?? ''}
                  onChange={e => setValues(v => ({ ...v, [r.name]: e.target.value }))}
                />
                <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>days</span>
              </div>
            </div>
          ))}
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Save thresholds'}
          </button>
        </form>
      )}
    </div>
  );
}
