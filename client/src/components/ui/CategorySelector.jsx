import { useEffect, useState } from 'react';
import { categoriesApi } from '../../api/categoriesApi';

/**
 * CategorySelector
 * Props:
 *   selected     – array of selected category IDs
 *   onChange(ids) – callback with new array
 *   max          – maximum selectable (default 3)
 */
export default function CategorySelector({ selected = [], onChange, max = 3 }) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading]       = useState(true);

  useEffect(() => {
    categoriesApi.list()
      .then(r => setCategories(r.data.data?.categories || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  function toggle(id) {
    if (selected.includes(id)) {
      onChange(selected.filter(s => s !== id));
    } else if (selected.length < max) {
      onChange([...selected, id]);
    }
  }

  if (loading) return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {[1,2,3,4].map(i => (
        <div key={i} className="skeleton" style={{ width: 110, height: 32, borderRadius: 8 }} />
      ))}
    </div>
  );

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {categories.map(cat => {
          const active = selected.includes(cat.id);
          const disabled = !active && selected.length >= max;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => toggle(cat.id)}
              disabled={disabled}
              title={disabled ? `Max ${max} categories` : cat.description || cat.name}
              style={{
                display:        'inline-flex',
                alignItems:     'center',
                gap:            6,
                padding:        '5px 12px',
                borderRadius:   20,
                border:         `2px solid ${active ? cat.color : 'var(--border-color)'}`,
                background:     active ? cat.color + '22' : 'transparent',
                color:          active ? cat.color : 'var(--text-secondary)',
                fontWeight:     active ? 600 : 500,
                fontSize:       'var(--text-xs)',
                cursor:         disabled ? 'not-allowed' : 'pointer',
                opacity:        disabled ? 0.45 : 1,
                transition:     'all 0.15s',
                whiteSpace:     'nowrap',
              }}
            >
              <i className={`fas ${cat.icon}`} style={{ fontSize: '0.7rem' }} />
              {cat.name}
            </button>
          );
        })}
      </div>
      <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 6 }}>
        {selected.length}/{max} selected
      </p>
    </div>
  );
}
