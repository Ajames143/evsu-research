import { useState } from 'react';
import { progressApi } from '../../api/progressApi';
import Modal from '../ui/Modal.jsx';
import FlashMessage from '../ui/FlashMessage.jsx';
import MilestoneSuggestionPicker from './MilestoneSuggestionPicker.jsx';

function pctColor(p) {
  if (p === 100) return 'var(--color-success)';
  if (p >= 75)   return 'var(--color-info)';
  if (p >= 40)   return 'var(--color-accent)';
  return 'var(--color-danger)';
}

export default function ProgressUpdateModal({ proposal, onClose, onSaved, onEditDetails }) {
  const progress = Number(proposal.progress_percent) || 0;
  const [progressForm, setProgressForm] = useState({ milestone: '', percentage: progress, remarks: '' });
  const [progressSaving, setProgressSaving] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!progressSaving) onClose(); };

  const handleProgressSubmit = async (e) => {
    e?.preventDefault();
    if (progressSaving) return;
    setError('');
    if (!progressForm.milestone.trim()) {
      setError('Milestone name is required.');
      return;
    }
    const nextPercentage = Number(progressForm.percentage);
    if (progressForm.percentage === '' || !Number.isInteger(nextPercentage) || nextPercentage < progress || nextPercentage > 100) {
      setError(`Progress must be a whole number from ${progress}% to 100%.`);
      return;
    }
    setProgressSaving(true);
    try {
      await progressApi.add({
        proposal_id: proposal.id,
        milestone: progressForm.milestone.trim(),
        percentage: nextPercentage,
        remarks: progressForm.remarks.trim(),
      });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save progress update.');
    } finally {
      setProgressSaving(false);
    }
  };

  return (
    <Modal open onClose={close} title="Log Research Progress Update"
      footer={<>
        {onEditDetails && (
          <button type="button" className="btn btn--ghost" disabled={progressSaving} onClick={onEditDetails}>
            Edit research details
          </button>
        )}
        <button className="btn btn--ghost" onClick={close}>Cancel</button>
        <button className="btn btn--primary" onClick={handleProgressSubmit} disabled={
          progressSaving ||
          !progressForm.milestone.trim() ||
          progressForm.percentage === '' || !Number.isInteger(Number(progressForm.percentage)) ||
          Number(progressForm.percentage) < progress ||
          Number(progressForm.percentage) > 100
        }>
          {progressSaving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-check" /> Save Progress Update</>}
        </button>
      </>}
    >
      <FlashMessage inline type="danger" message={error} onClose={() => setError('')} />
      <p style={{ marginBottom: 'var(--space-4)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
        Update milestone status for: <strong>{proposal.title}</strong>
      </p>

      <form onSubmit={handleProgressSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <div className="form-group" style={{ margin: 0 }}>
          <MilestoneSuggestionPicker
            value={progressForm.milestone}
            onChange={milestone => setProgressForm(f => ({ ...f, milestone }))}
            placeholder="e.g. Hardware sensor deployment completed, Phase 1 data gathering"
            required
          />
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <label className="form-label" style={{ margin: 0 }}>Progress Percentage (%) <span style={{ color: 'var(--color-danger)' }}>*</span></label>
            <span style={{ fontWeight: 800, fontSize: '1.1rem', color: pctColor(Number(progressForm.percentage) || 0) }}>
              {progressForm.percentage || 0}%
            </span>
          </div>
          <input
            type="range"
            min={progress}
            max="100"
            step="1"
            value={progressForm.percentage}
            onChange={e => setProgressForm(f => ({ ...f, percentage: e.target.value }))}
            style={{ width: '100%', accentColor: 'var(--color-primary)', cursor: 'pointer' }}
          />
          <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
            {[25, 40, 50, 75, 90, 100].map(pct => (
              <button
                key={pct}
                type="button"
                className="btn btn--sm btn--ghost"
                disabled={pct < progress}
                style={{
                  padding: '2px 8px', fontSize: '0.75rem',
                  border: Number(progressForm.percentage) === pct ? '1px solid var(--color-primary)' : '1px solid var(--border-color)',
                  background: Number(progressForm.percentage) === pct ? 'var(--color-primary-light)' : 'transparent',
                  color: Number(progressForm.percentage) === pct ? 'var(--color-primary)' : 'var(--text-secondary)',
                  fontWeight: 600,
                }}
                onClick={() => setProgressForm(f => ({ ...f, percentage: pct }))}
              >
                {pct}%
              </button>
            ))}
          </div>
          <div style={{ marginTop: 7, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            Current progress is {progress}%. A progress update cannot reduce the recorded percentage.
          </div>
        </div>

        <div className="form-group" style={{ margin: 0 }}>
          <label className="form-label">Remarks / Details <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>(Optional)</span></label>
          <textarea
            className="form-input form-textarea"
            rows={3}
            value={progressForm.remarks}
            onChange={e => setProgressForm(f => ({ ...f, remarks: e.target.value }))}
            placeholder="Provide context, deliverables achieved, or next steps…"
            style={{ resize: 'vertical' }}
          />
        </div>

        <div style={{
          fontSize: 'var(--text-xs)', color: 'var(--text-muted)',
          background: 'var(--bg-input)', padding: '10px 12px',
          borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)',
          display: 'flex', alignItems: 'center', gap: 8
        }}>
          <i className="fas fa-bell" style={{ color: 'var(--color-primary)' }} />
          Saving will notify the research team and R&D monitoring administrators in real time.
        </div>
      </form>
    </Modal>
  );
}
