import { ACADEMIC_RANKS } from '../../utils/constants.js';

export default function AcademicRankFilter({ value, onChange, observedRanks = [] }) {
  const legacyRanks = [...new Set(observedRanks.filter(rank => rank && !ACADEMIC_RANKS.includes(rank)))]
    .sort((a, b) => a.localeCompare(b));
  const ranks = [...ACADEMIC_RANKS, ...legacyRanks];

  return (
    <label className="academic-rank-filter" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <span className="sr-only">Academic Rank</span>
      <i className="fas fa-user-graduate" style={{ position: 'absolute', left: 11, color: 'var(--text-muted)', pointerEvents: 'none', fontSize: '0.78rem' }} />
      <select
        className="form-select registry-filter__select"
        aria-label="Academic Rank"
        value={value}
        onChange={event => onChange(event.target.value)}
        style={{ width: 220, minWidth: 220, paddingLeft: 32, paddingRight: 36, fontSize: '0.82rem', borderRadius: 'var(--radius-full, 9999px)' }}
      >
        <option value="all">All Academic Ranks</option>
        {ranks.map(rank => <option key={rank} value={rank}>{rank}</option>)}
      </select>
    </label>
  );
}
