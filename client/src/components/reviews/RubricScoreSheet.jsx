import { useState, useMemo } from 'react';
import { REVIEW_RECOMMENDATIONS } from '../../utils/constants.js';

/**
 * RubricScoreSheet
 * One reviewer's score sheet for one assignment.
 *
 * The running total is computed here exactly as the server computes it
 * (score / max_score × weight, summed) so the number the reviewer watches
 * while scoring is the number that gets stored. If these two ever diverge the
 * sheet is lying to the person filling it in — that is why the formula is
 * duplicated rather than left to the response.
 *
 * Props:
 *   rubric    – { name, criteria: [{ id, label, description, weight, max_score }] }
 *   initial   – existing scores, for a read-only view of a filed sheet
 *   readOnly  – true once submitted
 *   saving    – disables submit while in flight
 *   onSubmit  – ({ scores, comments, recommendation }) => void
 */
export default function RubricScoreSheet({ rubric, initial = [], readOnly = false, saving = false, onSubmit }) {
  const [scores, setScores] = useState(() =>
    Object.fromEntries(initial.map(s => [s.criterion_id, String(s.score)]))
  );
  const [remarks, setRemarks] = useState(() =>
    Object.fromEntries(initial.map(s => [s.criterion_id, s.remarks || '']))
  );
  const [comments, setComments] = useState('');
  const [recommendation, setRecommendation] = useState('');

  const criteria = rubric?.criteria || [];

  const setScore = (id, v) => setScores(s => ({ ...s, [id]: v }));
  const setRemark = (id, v) => setRemarks(r => ({ ...r, [id]: v }));

  // Mirrors utils/reviewPanel.js weightedTotal.
  const { total, scoredCount } = useMemo(() => {
    let sum = 0, n = 0;
    for (const c of criteria) {
      const raw = scores[c.id];
      if (raw === undefined || raw === '') continue;
      const v = Number(raw);
      if (!Number.isFinite(v)) continue;
      sum += (v / Number(c.max_score)) * Number(c.weight);
      n += 1;
    }
    return { total: Math.round(sum * 100) / 100, scoredCount: n };
  }, [scores, criteria]);

  const complete = scoredCount === criteria.length && criteria.length > 0;
  const canSubmit = complete && comments.trim().length > 0 && !saving;

  const totalColor = total >= 80 ? 'var(--color-success)'
    : total >= 60 ? 'var(--color-warning)'
    : 'var(--color-danger)';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({
      scores: criteria.map(c => ({
        criterion_id: c.id,
        score: Number(scores[c.id]),
        remarks: remarks[c.id]?.trim() || null,
      })),
      comments: comments.trim(),
      recommendation: recommendation || undefined,
    });
  };

  if (!rubric) {
    return (
      <div className="alert alert--warning">
        No scoring instrument is active for this submission type. Ask an administrator to
        activate a rubric before this review can be filed.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {criteria.map((c, i) => {
          const value = scores[c.id] ?? '';
          return (
            <div key={c.id} className="card" style={{ padding: 'var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                <span style={{
                  fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-muted)',
                  fontVariantNumeric: 'tabular-nums', minWidth: '1.2rem', paddingTop: 4,
                }}>
                  {i + 1}
                </span>
                <div style={{ flex: 1, minWidth: '12rem' }}>
                  <label htmlFor={`score-${c.id}`} style={{ fontWeight: 600, fontSize: 'var(--text-sm)', display: 'block' }}>
                    {c.label}
                    <span style={{ marginLeft: 8, fontWeight: 500, color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                      {Number(c.weight)}% of total
                    </span>
                  </label>
                  {c.description && (
                    <p style={{ margin: '4px 0 0', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                      {c.description}
                    </p>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  <input
                    id={`score-${c.id}`}
                    className="form-input"
                    type="number"
                    min={0}
                    max={c.max_score}
                    step="0.5"
                    value={value}
                    disabled={readOnly}
                    onChange={e => setScore(c.id, e.target.value)}
                    style={{ width: '5rem', textAlign: 'right' }}
                    required
                  />
                  <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    / {c.max_score}
                  </span>
                </div>
              </div>

              <input
                className="form-input"
                value={remarks[c.id] ?? ''}
                disabled={readOnly}
                onChange={e => setRemark(c.id, e.target.value)}
                placeholder="Remarks on this criterion (optional)"
                style={{ marginTop: 'var(--space-3)', width: '100%', fontSize: 'var(--text-sm)' }}
              />
            </div>
          );
        })}
      </div>

      {/* Running total, computed the same way the server will */}
      <div className="card" style={{
        padding: 'var(--space-4)', display: 'flex', alignItems: 'center',
        gap: 'var(--space-4)', flexWrap: 'wrap',
      }}>
        <div style={{ flex: 1, minWidth: '10rem' }}>
          <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
            Weighted total
          </div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            {scoredCount} of {criteria.length} criteria scored
          </div>
        </div>
        <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, color: totalColor, fontVariantNumeric: 'tabular-nums' }}>
          {total}%
        </div>
      </div>

      {!readOnly && (
        <>
          <div className="form-group">
            <label className="form-label">
              Overall comments <span style={{ color: 'var(--color-danger)' }}>*</span>
            </label>
            <textarea
              className="form-input form-textarea"
              rows={5}
              value={comments}
              onChange={e => setComments(e.target.value)}
              placeholder="Your assessment of the submission as a whole…"
              style={{ width: '100%', resize: 'vertical' }}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Recommendation</label>
            <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
              {Object.entries(REVIEW_RECOMMENDATIONS).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  className={`btn btn--sm ${recommendation === key ? 'btn--outline' : 'btn--ghost'}`}
                  style={recommendation === key ? { color: cfg.color, borderColor: cfg.color } : undefined}
                  onClick={() => setRecommendation(recommendation === key ? '' : key)}
                >
                  <i className={`fas ${cfg.icon}`} /> {cfg.label}
                </button>
              ))}
            </div>
            <span className="form-hint">
              Advisory only — the panel chair makes the decision. Left blank, the score bands suggest one.
            </span>
          </div>

          <button type="submit" className="btn btn--primary btn--lg" disabled={!canSubmit} style={{ justifyContent: 'center' }}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</>
              : !complete ? <><i className="fas fa-lock" /> Score every criterion to submit</>
              : <><i className="fas fa-paper-plane" /> Submit Review</>}
          </button>
        </>
      )}
    </form>
  );
}
