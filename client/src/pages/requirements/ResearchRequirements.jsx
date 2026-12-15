import { useState, useEffect, useCallback, useRef } from 'react';
import { researchRequirementsApi } from '../../api/researchRequirementsApi';
import { useToast } from '../../components/ui/Toast.jsx';
import { reportRefreshError } from '../../utils/backgroundRefresh.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';

/**
 * RMEO Head's editor for rank-based research output thresholds.
 *
 * The thresholds themselves are university policy decided outside this
 * system — this screen only records the current value per rank so the
 * compliance dashboard has something to compare actual output against.
 * There is no history: saving overwrites whatever was there before, exactly
 * like changing a setting.
 */
export default function ResearchRequirements() {
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchRows = useCallback(({ background = false } = {}) => {
    if (!background) { setLoading(true); setError(''); }
    researchRequirementsApi.list()
      .then(r => setRows(r.data))
      .catch(e => {
        // A refresh after a save keeps the rows on screen and reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else setError(e.response?.data?.error || 'Failed to load research requirements.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchRows(); }, [fetchRows]);
  useEffect(() => { document.title = 'Research Requirements | EVSU RMEIMS'; }, []);

  const updateField = (rank, field, value) => {
    setRows(prev => prev.map(r => r.academic_rank === rank ? { ...r, [field]: value } : r));
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setError('');
    try {
      const payload = rows.map(r => ({
        academic_rank: r.academic_rank,
        min_proposals: Number(r.min_proposals) || 0,
        min_publications: Number(r.min_publications) || 0,
        min_completed_papers: Number(r.min_completed_papers) || 0,
      }));
      await researchRequirementsApi.upsertAll(payload);
      toast.success('Research requirements updated.');
      fetchRows({ background: true });
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to save research requirements.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Research Requirements</h1>
          <p className="content__subtitle">
            Set the minimum yearly research output expected per academic rank. These
            thresholds are policy decisions made outside this system — this screen only
            records the current value so faculty compliance can be tracked against it.
          </p>
        </div>
        <div className="content__actions">
          <button className="btn btn--primary" onClick={handleSaveAll} disabled={saving || loading}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save All</>}
          </button>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th style={{ paddingLeft: 24 }}>Academic Rank</th>
                <th>Min Proposals / Year</th>
                <th>Min Publications / Year</th>
                <th>Min Completed Papers / Year</th>
                <th style={{ paddingRight: 24 }}>Last Updated</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ padding: 40, textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : rows.map(r => (
                <tr key={r.academic_rank}>
                  <td style={{ paddingLeft: 24, fontWeight: 500, color: 'var(--text-primary)' }}>{r.academic_rank}</td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className="form-input"
                      style={{ width: 110 }}
                      value={r.min_proposals}
                      onChange={e => updateField(r.academic_rank, 'min_proposals', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className="form-input"
                      style={{ width: 110 }}
                      value={r.min_publications}
                      onChange={e => updateField(r.academic_rank, 'min_publications', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className="form-input"
                      style={{ width: 110 }}
                      value={r.min_completed_papers}
                      onChange={e => updateField(r.academic_rank, 'min_completed_papers', e.target.value)}
                    />
                  </td>
                  <td style={{ paddingRight: 24, color: 'var(--text-muted)', fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>
                    {r.updated_at ? new Date(r.updated_at).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : 'Not set'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
