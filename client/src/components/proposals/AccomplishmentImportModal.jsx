import { useState } from 'react';
import { verificationsApi } from '../../api/verificationsApi';
import Modal from '../ui/Modal.jsx';

function groupMessages(messages) {
  const groups = new Map();
  for (const { sheet, row, message } of messages) {
    const key = JSON.stringify([sheet, message]);
    if (!groups.has(key)) groups.set(key, { key, sheet, message, rows: [] });
    groups.get(key).rows.push(row);
  }
  return [...groups.values()];
}

export default function AccomplishmentImportModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const messages = result ? groupMessages([...result.skipped, ...result.warnings]) : [];

  const close = () => { if (!importing) onClose(); };

  const submit = async event => {
    event.preventDefault();
    if (!file || importing) return;
    setImporting(true);
    setError('');
    try {
      const { data } = await verificationsApi.importAccomplishments(file);
      setResult(data);
      if (data.imported || data.updated || data.profilesUpdated) onImported();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not import the workbook. Please try again.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal open onClose={close} title="Import Research Accomplishments" footer={<>
      <button type="button" className="btn btn--ghost" onClick={close} disabled={importing}>{result ? 'Close' : 'Cancel'}</button>
      {!result && <button type="submit" form="accomplishment-import" className="btn btn--primary" disabled={!file || importing}>
        {importing ? 'Importing…' : 'Import'}
      </button>}
    </>}>
      {result ? <>
        <p role="status">{result.imported} added, {result.updated} updated, {result.duplicates} unchanged, {result.skipped.length} skipped. Updated {result.profilesUpdated} faculty {result.profilesUpdated === 1 ? 'profile' : 'profiles'}.</p>
        {messages.length > 0 && <ul style={{ paddingInlineStart: 'var(--space-5)' }}>
          {messages.map(({ key, sheet, rows, message }) => (
            <li key={key}><strong>{sheet}, {rows.length === 1 ? 'row' : 'rows'} {rows.join(', ')}</strong> — {message}</li>
          ))}
        </ul>}
      </> : <form id="accomplishment-import" onSubmit={submit}>
        <p>Upload an EVSU Research Records workbook to update matching accomplishments and faculty profiles. New and changed accomplishments enter For Verification.</p>
        <label className="form-label" htmlFor="accomplishment-workbook">Excel workbook (.xlsx)</label>
        <input id="accomplishment-workbook" className="form-input" type="file" accept=".xlsx"
          onChange={event => setFile(event.target.files[0] ?? null)} disabled={importing} />
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>}
    </Modal>
  );
}
