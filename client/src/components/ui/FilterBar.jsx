import { useState, useEffect, useRef, useId } from 'react';
import DateRangeFilter from './DateRangeFilter.jsx';

/**
 * A config-driven row of list filters, paired with the useFilters hook.
 *
 * Each field declares what it filters and how, and FilterBar renders the
 * matching control, a removable chip for every active filter, and "Clear all".
 * Fields past `primaryCount` sit behind a "More filters" toggle so a narrow
 * screen is not a wall of selects.
 *
 * Field types:
 *   search     { key, placeholder }
 *   select     { key, label, options, allLabel }      one value
 *   multi      { key, label, options }                 several values, OR-ed server-side
 *   dateRange  { label, from, to, presets? }           two param keys; presets [{ label, from, to }]
 *   range      { label, min, max, prefix }             two param keys (declare both 'text' in useFilters)
 *   tristate   { key, label, yesLabel, noLabel }       '' | 'true' | 'false'
 *   chip       { key, label }                          no control (the page has its own); only its chip
 *
 * `options` are [{ value, label?, count? }]; a count renders beside the label.
 * A select or multi field may name an `icon` (a Font Awesome class, e.g.
 * 'fa-building-columns') shown inside the control.
 *
 * `variant="pills"` draws the controls as rounded pills, as on the Research page.
 */

const optionLabel = (field, value) => {
  const opt = field.options?.find(o => String(o.value) === String(value));
  return opt?.label ?? String(value);
};

function OptionText({ option }) {
  return (
    <>
      <span className="filter-multi__label">{option.label ?? option.value}</span>
      {option.count !== undefined && <span className="filter-multi__count">{option.count}</span>}
    </>
  );
}

/** A dropdown of checkboxes. Closes on outside click and Escape. */
function MultiSelect({ field, selected, onToggle }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const panelId = useId();
  const options = field.options || [];
  const searchable = options.length > 8;

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const needle = query.trim().toLowerCase();
  const visible = needle
    ? options.filter(o => String(o.label ?? o.value).toLowerCase().includes(needle))
    : options;

  return (
    <div className="filter-multi" ref={ref}>
      <button
        type="button"
        className={`form-select filter-multi__trigger${selected.length ? ' filter-multi__trigger--active' : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(o => !o)}
      >
        {field.label}
        {selected.length > 0 && <span className="filter-multi__badge">{selected.length}</span>}
      </button>
      {open && (
        <div className="filter-multi__panel" id={panelId} role="group" aria-label={field.label}>
          {searchable && (
            <input
              type="search"
              className="form-input filter-multi__search"
              placeholder={`Find ${field.label.toLowerCase()}…`}
              aria-label={`Find ${field.label}`}
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          )}
          {visible.length === 0 ? (
            <p className="filter-multi__empty">{options.length ? 'No matches' : 'No values yet'}</p>
          ) : (
            <ul className="filter-multi__list">
              {visible.map(o => (
                <li key={o.value}>
                  <label className="filter-multi__option">
                    <input
                      type="checkbox"
                      checked={selected.includes(String(o.value))}
                      onChange={() => onToggle(String(o.value))}
                    />
                    <OptionText option={o} />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function FieldControl({ field, filters }) {
  const { values, inputs, set, toggle } = filters;

  switch (field.type) {
    case 'search':
      return (
        <div className="filter-bar__search">
          <i className="fas fa-search" aria-hidden="true" />
          <input
            type="search"
            className="form-input"
            placeholder={field.placeholder || 'Search…'}
            aria-label={field.label || field.placeholder || 'Search'}
            value={inputs[field.key] ?? ''}
            onChange={e => set(field.key, e.target.value)}
          />
        </div>
      );

    case 'select':
      return (
        <select
          className="form-select filter-bar__select"
          aria-label={field.label}
          value={values[field.key] ?? ''}
          onChange={e => field.onChange ? field.onChange(e.target.value) : set(field.key, e.target.value)}
        >
          <option value="">{field.allLabel || `All ${field.label}`}</option>
          {(field.options || []).map(o => (
            <option key={o.value} value={o.value}>
              {o.label ?? o.value}{o.count !== undefined ? ` (${o.count})` : ''}
            </option>
          ))}
        </select>
      );

    case 'multi':
      return <MultiSelect field={field} selected={values[field.key] || []} onToggle={v => toggle(field.key, v)} />;

    case 'dateRange':
      return (
        <DateRangeFilter
          from={values[field.from]}
          to={values[field.to]}
          onFromChange={v => set(field.from, v)}
          onToChange={v => set(field.to, v)}
          label={field.label}
          extraPresets={field.presets}
        />
      );

    case 'range':
      return (
        <fieldset className="filter-range">
          <legend className="filter-range__legend">{field.label}</legend>
          {[[field.min, 'Min'], [field.max, 'Max']].map(([key, word]) => (
            <input
              key={key}
              type="number"
              min="0"
              inputMode="decimal"
              className="form-input filter-range__input"
              placeholder={`${field.prefix || ''}${word}`}
              aria-label={`${field.label} ${word.toLowerCase()}`}
              // Declare range keys as 'text' in useFilters so typing is debounced.
              value={inputs[key] ?? values[key] ?? ''}
              onChange={e => set(key, e.target.value)}
            />
          ))}
        </fieldset>
      );

    case 'chip':
      return null;

    case 'tristate':
      return (
        <select
          className="form-select filter-bar__select"
          aria-label={field.label}
          value={values[field.key] ?? ''}
          onChange={e => set(field.key, e.target.value)}
        >
          <option value="">{field.label}: Any</option>
          <option value="true">{field.yesLabel || `${field.label}: Yes`}</option>
          <option value="false">{field.noLabel || `${field.label}: No`}</option>
        </select>
      );

    case 'custom':
      return typeof field.render === 'function' ? field.render({ values, set, toggle, filters }) : null;

    default:
      return null;
  }
}

/** The control, with its icon drawn inside it when the field names one. */
function FieldSlot({ field, filters }) {
  const control = <FieldControl field={field} filters={filters} />;
  if (!field.icon || !['select', 'multi', 'tristate'].includes(field.type)) return control;
  return (
    <span className="filter-bar__field">
      <i className={`fas ${field.icon} filter-bar__field-icon`} aria-hidden="true" />
      {control}
    </span>
  );
}

/** One removable chip per applied value. */
function activeChips(fields, filters) {
  const { values, set, toggle } = filters;
  const chips = [];
  for (const f of fields) {
    if (f.hideChip) continue;
    if (f.type === 'custom') {
      if (typeof f.getChip === 'function') {
        const c = f.getChip({ values, set, filters });
        if (c) chips.push(c);
      }
      continue;
    }
    if (f.type === 'multi') {
      for (const v of values[f.key] || []) {
        chips.push({ id: `${f.key}:${v}`, text: `${f.label}: ${optionLabel(f, v)}`, remove: () => toggle(f.key, v) });
      }
    } else if (f.type === 'dateRange' || f.type === 'range') {
      const [lo, hi] = f.type === 'dateRange' ? [f.from, f.to] : [f.min, f.max];
      if (!values[lo] && !values[hi]) continue;
      const fmt = (v) => (f.prefix && v ? `${f.prefix}${Number(v).toLocaleString()}` : v);
      const text = values[lo] && values[hi]
        ? `${fmt(values[lo])} – ${fmt(values[hi])}`
        : values[lo] ? `from ${fmt(values[lo])}` : `up to ${fmt(values[hi])}`;
      chips.push({ id: f.label, text: `${f.label}: ${text}`, remove: () => { filters.setMany({ [lo]: '', [hi]: '' }); } });
    } else if (values[f.key]) {
      const v = values[f.key];
      const text = f.type === 'search' ? `“${v}”`
        : f.type === 'chip' ? f.label
        : f.type === 'tristate' ? `${f.label}: ${v === 'true' ? 'Yes' : 'No'}`
          : `${f.label}: ${optionLabel(f, v)}`;
      chips.push({ id: f.key, text, remove: () => set(f.key, '') });
    }
  }
  return chips;
}

export default function FilterBar({ fields, filters, primaryCount = fields.length, actions = null, variant }) {
  const primary = fields.slice(0, primaryCount);
  const secondary = fields.slice(primaryCount);
  const chips = activeChips(fields, filters);
  const secondaryActive = secondary.some(f => chips.some(c => c.id.startsWith(f.key ?? f.label)));
  const [showMore, setShowMore] = useState(secondaryActive);

  return (
    <div className={`filter-bar${variant === 'pills' ? ' filter-bar--pills' : ''}`}>
      <div className="filter-bar__row">
        {primary.map(f => <FieldSlot key={f.key ?? f.label} field={f} filters={filters} />)}
        {secondary.length > 0 && (
          <button
            type="button"
            className="btn btn--ghost filter-bar__more"
            aria-expanded={showMore}
            onClick={() => setShowMore(s => !s)}
          >
            <i className="fas fa-sliders" aria-hidden="true" />
            {showMore ? 'Fewer filters' : 'More filters'}
          </button>
        )}
        {actions && <div className="filter-bar__actions">{actions}</div>}
      </div>

      {showMore && secondary.length > 0 && (
        <div className="filter-bar__row filter-bar__row--secondary">
          {secondary.map(f => <FieldSlot key={f.key ?? f.label} field={f} filters={filters} />)}
        </div>
      )}

      {chips.length > 0 && (
        <div className="filter-bar__active" aria-label="Active filters">
          {chips.map(c => (
            <button key={c.id} type="button" className="filter-chip filter-chip--removable" onClick={c.remove}>
              {c.text}
              <i className="fas fa-times" aria-label="Remove filter" />
            </button>
          ))}
          <button type="button" className="btn btn--ghost btn--sm" onClick={filters.clear}>Clear all</button>
        </div>
      )}
    </div>
  );
}
