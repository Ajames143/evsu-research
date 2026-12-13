import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../../api/axios';

/**
 * ProposalComboBox
 *
 * A search-as-you-type proposal picker that calls
 * GET /proposals?search=<term>&per_page=20 so there is no hard row cap.
 *
 * Props:
 *   value       – current proposal_id (number | '')
 *   onChange    – (newId: number | '') => void
 *   id          – HTML id for the input (links to <label htmlFor>)
 *   required    – bool
 *   placeholder – string
 *   disabled    – bool
 */
export default function ProposalComboBox({
  value,
  onChange,
  id,
  required = false,
  placeholder = '— Type to search proposals —',
  disabled = false,
  onlyProposals = true,
  progressOnly = false,
}) {
  const [query,         setQuery]         = useState('');
  const [results,       setResults]       = useState([]);
  const [open,          setOpen]          = useState(false);
  const [loading,       setLoading]       = useState(false);
  const [selectedLabel, setSelectedLabel] = useState('');

  const inputRef = useRef(null);
  const listRef  = useRef(null);
  const timer    = useRef(null);

  /* Resolve display label when an external value is set */
  useEffect(() => {
    if (!value) { setSelectedLabel(''); return; }
    const hit = results.find(p => String(p.id) === String(value));
    if (hit) { setSelectedLabel(hit.title); return; }
    api.get(`/proposals/${value}`)
      .then(r => setSelectedLabel(r.data?.title || String(value)))
      .catch(() => setSelectedLabel(String(value)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const search = useCallback(async (term) => {
    setLoading(true);
    try {
      const res = await api.get('/proposals', { params: { search: term, per_page: 20 } });
      const raw = res.data?.data || [];
      let list = onlyProposals
        ? raw.filter(p =>
            p.stage !== 'completed' &&
            p.status !== 'completed' &&
            p.submission_type !== 'complete_paper' &&
            Number(p.progress_percent || 0) < 100
          )
        : raw;
      if (progressOnly) {
        list = list.filter(p => p.submission_type === 'proposal' && p.stage === 'ongoing');
      }
      setResults(list);
      setOpen(true);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [onlyProposals, progressOnly]);

  const handleInput = (e) => {
    const v = e.target.value;
    setQuery(v);
    if (value) onChange('');   // clear selection when user starts retyping
    clearTimeout(timer.current);
    if (!v.trim()) { setResults([]); setOpen(false); return; }
    timer.current = setTimeout(() => search(v.trim()), 280);
  };

  const handleFocus = () => {
    if (query.trim()) search(query.trim());
    else if (results.length) setOpen(true);
    else search('');           // show first 20 on empty focus
  };

  const handleSelect = (proposal) => {
    onChange(proposal.id, proposal);
    setSelectedLabel(proposal.title);
    setQuery('');
    setOpen(false);
  };

  /* Close on outside click */
  useEffect(() => {
    const close = (e) => {
      if (!inputRef.current?.contains(e.target) && !listRef.current?.contains(e.target))
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const displayValue = value ? selectedLabel : query;

  return (
    <div style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        className="form-input"
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        value={displayValue}
        onChange={handleInput}
        onFocus={handleFocus}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-haspopup="listbox"
        style={{ paddingRight: '2rem' }}
      />

      <span style={{
        position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)',
        pointerEvents: 'none', color: 'var(--text-muted)', fontSize: '0.75rem',
      }}>
        {loading ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-chevron-down" />}
      </span>

      {/* Hidden field so browser required validation fires against the id */}
      <input type="hidden" value={value ?? ''} required={required} />

      {open && results.length > 0 && (
        <ul
          ref={listRef}
          role="listbox"
          style={{
            position: 'absolute', zIndex: 9999, top: 'calc(100% + 4px)', left: 0, right: 0,
            maxHeight: 240, overflowY: 'auto',
            background: 'var(--bg-card)', border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)',
            listStyle: 'none', margin: 0, padding: '4px 0',
          }}
        >
          {results.map(p => {
            const isSelected = String(p.id) === String(value);
            return (
              <li
                key={p.id}
                role="option"
                aria-selected={isSelected}
                onMouseDown={() => handleSelect(p)}
                style={{
                  padding: '0.5rem 0.75rem', cursor: 'pointer',
                  fontSize: 'var(--text-sm)',
                  color:      isSelected ? 'var(--color-primary)'       : 'var(--text-primary)',
                  background: isSelected ? 'var(--color-primary-light)' : 'transparent',
                  transition: 'background 0.1s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg-secondary)'; }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = isSelected ? 'var(--color-primary-light)' : 'transparent';
                }}
              >
                <span style={{ fontWeight: 500 }}>{p.title}</span>
                {p.status && (
                  <span style={{ marginLeft: 6, fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    ({p.status.replace(/_/g, ' ')})
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {open && !loading && results.length === 0 && query.trim() && (
        <div style={{
          position: 'absolute', zIndex: 9999, top: 'calc(100% + 4px)', left: 0, right: 0,
          background: 'var(--bg-card)', border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-lg)',
          padding: '0.5rem 0.75rem', fontSize: 'var(--text-sm)', color: 'var(--text-muted)',
        }}>
          No proposals match "<strong>{query}</strong>"
        </div>
      )}
    </div>
  );
}
