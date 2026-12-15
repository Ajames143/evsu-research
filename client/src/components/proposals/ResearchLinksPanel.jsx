import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { proposalsApi } from '../../api/proposalsApi';
import StatusBadge from '../ui/StatusBadge.jsx';
import FlashMessage from '../ui/FlashMessage.jsx';
import { formatDate } from '../../utils/helpers.js';
import LoadError from '../ui/LoadError.jsx';

/**
 * Linked Research — one project across its records (migration 081): the
 * proposal, the complete paper that completes it, and the publications that
 * report it. The owner or ORME links them here; the Monitoring Queue reads
 * these links to spot completed work that was never reviewed or published.
 */
export default function ResearchLinksPanel({ proposalId }) {
  const { data, loading, error, refetch } = useFetch(`/proposals/${proposalId}/links`);
  const [parentChoice, setParentChoice] = useState('');
  const [pubChoice, setPubChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);

  if (error) return <LoadError compact message={error} onRetry={refetch} />;
  if (loading || !data) return null;

  const run = async (call, success) => {
    setBusy(true);
    try {
      await call();
      setFlash({ type: 'success', msg: success });
      setParentChoice('');
      setPubChoice('');
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update the link.' });
    } finally { setBusy(false); }
  };

  const isPaper = data.submission_type === 'complete_paper';
  const options = data.options;

  return (
    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <div style={{ marginBottom: 'var(--space-4)' }}>
        <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>
          Linked Research
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
          The proposal, complete paper and publications of this research project
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {isPaper ? (
        <div className="form-group">
          <label className="form-label">Proposal this paper completes</label>
          {data.parent ? (
            <div className="cluster" style={{ gap: 'var(--space-2)', alignItems: 'center' }}>
              <Link to={`/research/${data.parent.id}`} style={{ fontWeight: 600 }}>{data.parent.title}</Link>
              {/* An accepted paper finishes its proposal: one study, Completed,
                  and the link stays (the server refuses to change it). */}
              <StatusBadge status={data.paper_accepted ? 'completed' : data.parent.stage} />
              {data.paper_accepted && <span className="form-hint" style={{ margin: 0 }}>Completed by this accepted paper</span>}
              {data.can_link && !data.paper_accepted && (
                <button className="btn btn--ghost btn--sm" disabled={busy}
                        onClick={() => run(() => proposalsApi.setLinkParent(proposalId, null), 'Proposal link removed.')}>
                  Unlink
                </button>
              )}
            </div>
          ) : data.can_link && options?.parents.length ? (
            <div className="cluster" style={{ gap: 'var(--space-2)' }}>
              <select className="form-select" value={parentChoice} onChange={e => setParentChoice(e.target.value)} style={{ maxWidth: '28rem' }}>
                <option value="">Choose a proposal…</option>
                {options.parents.map(p => (
                  <option key={p.id} value={p.id}>{p.reference_code ? `${p.reference_code} · ` : ''}{p.title}</option>
                ))}
              </select>
              <button className="btn btn--primary btn--sm" disabled={busy || !parentChoice}
                      onClick={() => run(() => proposalsApi.setLinkParent(proposalId, parentChoice), 'Linked to the proposal.')}>
                Link
              </button>
            </div>
          ) : (
            <p className="form-hint">Not linked to a proposal.</p>
          )}
        </div>
      ) : (
        <div className="form-group">
          <label className="form-label">Complete paper</label>
          {data.papers.length ? data.papers.map(p => (
            <div key={p.id} className="cluster" style={{ gap: 'var(--space-2)', alignItems: 'center' }}>
              <Link to={`/research/${p.id}`} style={{ fontWeight: 600 }}>{p.title}</Link>
              <StatusBadge kind="stage" status={p.stage} submissionType="complete_paper" />
            </div>
          )) : (
            <p className="form-hint">No complete paper is linked yet. Link it from the complete paper's own page.</p>
          )}
        </div>
      )}

      <div className="form-group" style={{ marginBottom: 0 }}>
        <label className="form-label">Publications</label>
        {data.publications.length === 0 && <p className="form-hint">No publication is linked yet.</p>}
        {data.publications.map(p => (
          <div key={p.id} className="cluster" style={{ gap: 'var(--space-2)', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
            <Link to="/publications" style={{ fontWeight: 600 }}>{p.title}</Link>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {[p.journal_name, p.publication_date && formatDate(p.publication_date)].filter(Boolean).join(' · ')}
            </span>
            <StatusBadge status={p.verification_status} />
            {data.can_link && p.proposal_id === proposalId && (
              <button className="btn btn--ghost btn--sm" disabled={busy}
                      onClick={() => run(() => proposalsApi.unlinkPublication(proposalId, p.id), 'Publication unlinked.')}>
                Unlink
              </button>
            )}
          </div>
        ))}
        {data.can_link && options?.publications.length > 0 && (
          <div className="cluster" style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
            <select className="form-select" value={pubChoice} onChange={e => setPubChoice(e.target.value)} style={{ maxWidth: '28rem' }}>
              <option value="">Link a publication…</option>
              {options.publications.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <button className="btn btn--primary btn--sm" disabled={busy || !pubChoice}
                    onClick={() => run(() => proposalsApi.linkPublication(proposalId, pubChoice), 'Publication linked.')}>
              Link
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
