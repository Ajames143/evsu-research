import { useState } from 'react';
import { useFetch } from '../../hooks/useFetch.js';
import { proposalsApi } from '../../api/proposalsApi';
import LoadError from '../ui/LoadError.jsx';

/**
 * Research Opportunities — each pathway rated High / Medium / Low
 * (migration 083). ORME's rating is official; the researcher can suggest one,
 * which ORME sees beside it.
 */
const BADGE = { high: 'badge--success', medium: 'badge--warning', low: 'badge--info' };
const label = (r) => (r ? r[0].toUpperCase() + r.slice(1) : '');

export default function OpportunityRatingsPanel({ proposalId, onError }) {
  const { data, error, refetch } = useFetch(`/proposals/${proposalId}/opportunities`);
  const [saving, setSaving] = useState('');

  if (error) return <LoadError compact message={error} onRetry={refetch} />;
  if (!data) return null;
  const { can_rate: canRate, can_suggest: canSuggest, ratings } = data;

  const save = async (dimension, rating) => {
    setSaving(dimension);
    try {
      if (canRate) await proposalsApi.rateOpportunity(proposalId, dimension, { rating });
      else await proposalsApi.suggestOpportunity(proposalId, dimension, { rating });
      refetch();
    } catch (err) {
      onError?.(err.response?.data?.error || 'Failed to save the rating.');
    } finally { setSaving(''); }
  };

  return (
    <div className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
      <div style={{ fontWeight: 700, fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-2)' }}>
        Research Opportunities
      </div>
      <p className="form-hint" style={{ marginBottom: 'var(--space-3)' }}>
        {canRate ? 'Your rating is the official one.' : canSuggest ? 'ORME sets the official rating; you may suggest one.' : 'Rated by ORME.'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {data.dimensions.map(d => {
          const mine = canRate ? d.official_rating : d.suggested_rating;
          return (
            <div key={d.dimension}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-2)' }}>
                <span style={{ fontSize: 'var(--text-sm)', fontWeight: 500, color: 'var(--text-primary)' }}>{d.label}</span>
                {d.official_rating
                  ? <span className={`badge badge--sm ${BADGE[d.official_rating]}`}>{label(d.official_rating)}</span>
                  : <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Not rated</span>}
              </div>
              {d.suggested_rating && (
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Researcher suggests {label(d.suggested_rating)}{d.suggested_note ? `: ${d.suggested_note}` : ''}
                </div>
              )}
              {(canRate || canSuggest) && (
                <select
                  className="form-select"
                  aria-label={`${canRate ? 'Rate' : 'Suggest'} ${d.label}`}
                  value={mine || ''}
                  disabled={saving === d.dimension}
                  onChange={e => save(d.dimension, e.target.value)}
                  style={{ marginTop: 4, fontSize: 'var(--text-xs)', padding: '2px 8px' }}
                >
                  <option value="">{canRate ? 'Not rated' : 'No suggestion'}</option>
                  {ratings.map(r => <option key={r} value={r}>{label(r)}</option>)}
                </select>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
