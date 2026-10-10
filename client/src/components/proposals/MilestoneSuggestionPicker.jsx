import { useState, useRef, useEffect, useMemo } from 'react';

/**
 * Standard Academic Research Milestones grouped by research workflow phase.
 * Pure text only — no icons, no emojis.
 */
export const MILESTONE_GROUPS = [
  {
    category: 'Preparation & Compliance',
    items: [
      { id: 'lit_review', label: 'Literature Review & Theoretical Framework Finalized' },
      { id: 'ethics_clearance', label: 'Research Ethics Clearance & Institutional Permits Approved' },
      { id: 'instrument_validation', label: 'Research Instrument Design & Expert Validation Completed' },
    ],
  },
  {
    category: 'System & Prototype Development',
    items: [
      { id: 'system_design', label: 'System Architecture & Engineering Design Finalized' },
      { id: 'hardware_deployment', label: 'Hardware Sensor & Equipment Deployment Completed' },
      { id: 'software_build', label: 'Software Application Prototype / Initial Build Completed' },
    ],
  },
  {
    category: 'Data Gathering & Fieldwork',
    items: [
      { id: 'field_surveys', label: 'Field Surveys & Questionnaire Administration Conducted' },
      { id: 'data_gathering_p1', label: 'Phase 1 Data Gathering & Sampling Completed' },
      { id: 'data_gathering_p2', label: 'Phase 2 Experimental Testing & Field Measurements Done' },
      { id: 'pilot_testing', label: 'Pilot Testing & Field Validation Finished' },
    ],
  },
  {
    category: 'Analysis & Synthesis',
    items: [
      { id: 'data_analysis', label: 'Statistical Analysis & Data Interpretation Complete' },
      { id: 'results_validation', label: 'Findings Triangulation & Results Validation Concluded' },
    ],
  },
  {
    category: 'Documentation & Presentation',
    items: [
      { id: 'draft_manuscript', label: 'Full Research Manuscript / Final Report Draft Completed' },
      { id: 'in_house_presentation', label: 'In-House Review / Research Colloquium Presentation Done' },
    ],
  },
  {
    category: 'IP & Publication',
    items: [
      { id: 'ip_patent', label: 'Patent / Intellectual Property (IP) / Copyright Application Filed' },
      { id: 'journal_publication', label: 'Journal Manuscript Submitted for Peer-Reviewed Publication' },
    ],
  },
  {
    category: 'Other',
    items: [
      { id: 'other', label: 'Other (Please specify)' },
    ],
  },
];

const ALL_ITEMS = MILESTONE_GROUPS.flatMap(g => g.items);

/**
 * MilestoneSuggestionPicker
 *
 * Integrated dropdown suggestion picker inside the input box:
 * - Multi-select checkboxes
 * - Search filter inside dropdown
 * - "Other (Please specify)" option
 * - No icons, no emojis — clean, professional styling
 */
export default function MilestoneSuggestionPicker({
  value = '',
  onChange,
  placeholder = 'e.g. Hardware sensor deployment completed, Phase 1 data gathering',
  required = true,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [otherChecked, setOtherChecked] = useState(false);
  const [otherText, setOtherText] = useState('');
  const [freeText, setFreeText] = useState('');

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const searchInputRef = useRef(null);

  // Sync internal state when external value is cleared
  useEffect(() => {
    if (!value) {
      setSelectedIds([]);
      setOtherChecked(false);
      setOtherText('');
      setFreeText('');
    }
  }, [value]);

  // Close dropdown on click outside
  useEffect(() => {
    if (!dropdownOpen) return;
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [dropdownOpen]);

  // Focus search box when dropdown opens
  useEffect(() => {
    if (dropdownOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [dropdownOpen]);

  // Build combined string to notify parent
  const emitValue = (currentIds, isOther, currentOtherText, currentFreeText) => {
    const parts = [];

    // Selected suggestion labels
    currentIds.forEach(id => {
      const item = ALL_ITEMS.find(x => x.id === id);
      if (item && item.id !== 'other') {
        parts.push(item.label);
      }
    });

    // Specified "Other" text
    if (isOther && currentOtherText.trim()) {
      parts.push(currentOtherText.trim());
    }

    // Direct manual text
    if (currentFreeText && currentFreeText.trim()) {
      parts.push(currentFreeText.trim());
    }

    onChange?.(parts.join('; '));
  };

  const handleToggleItem = (id) => {
    if (id === 'other') {
      const nextOther = !otherChecked;
      setOtherChecked(nextOther);
      emitValue(selectedIds, nextOther, otherText, freeText);
      return;
    }

    const isSelected = selectedIds.includes(id);
    const nextIds = isSelected
      ? selectedIds.filter(x => x !== id)
      : [...selectedIds, id];

    setSelectedIds(nextIds);
    emitValue(nextIds, otherChecked, otherText, freeText);
  };

  const handleRemoveChip = (id) => {
    if (id === 'other') {
      setOtherChecked(false);
      setOtherText('');
      emitValue(selectedIds, false, '', freeText);
      return;
    }
    const nextIds = selectedIds.filter(x => x !== id);
    setSelectedIds(nextIds);
    emitValue(nextIds, otherChecked, otherText, freeText);
  };

  const handleOtherChange = (e) => {
    const val = e.target.value;
    setOtherText(val);
    emitValue(selectedIds, true, val, freeText);
  };

  const handleFreeTextChange = (e) => {
    const val = e.target.value;
    setFreeText(val);
    emitValue(selectedIds, otherChecked, otherText, val);
  };

  const handleClearAll = () => {
    setSelectedIds([]);
    setOtherChecked(false);
    setOtherText('');
    setFreeText('');
    onChange?.('');
  };

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return MILESTONE_GROUPS;

    return MILESTONE_GROUPS.map(g => ({
      ...g,
      items: g.items.filter(item =>
        item.label.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      ),
    })).filter(g => g.items.length > 0);
  }, [searchQuery]);

  const selectedCount = selectedIds.length + (otherChecked ? 1 : 0);
  const hasSelections = selectedCount > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, position: 'relative' }} ref={containerRef}>
      <label className="form-label" style={{ margin: 0 }}>
        Milestone / Accomplishment {required && <span style={{ color: 'var(--color-danger)' }}>*</span>}
      </label>

      {/* ── Main Input Box with integrated selections and dropdown trigger ── */}
      <div
        className="form-input"
        onClick={() => {
          setDropdownOpen(true);
          inputRef.current?.focus();
        }}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 6,
          minHeight: 42,
          padding: '5px 34px 5px 10px',
          position: 'relative',
          cursor: 'text',
          borderColor: dropdownOpen ? 'var(--color-primary)' : 'var(--border-color)',
          boxShadow: dropdownOpen ? 'var(--shadow-focus)' : 'none',
          backgroundColor: '#ffffff',
        }}
      >
        {/* Selected suggestion tags inside the input */}
        {selectedIds.map(id => {
          const item = ALL_ITEMS.find(x => x.id === id);
          if (!item) return null;
          return (
            <span
              key={id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '2px 8px',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.78rem',
                fontWeight: 600,
                background: 'var(--color-primary-light)',
                color: 'var(--color-primary)',
                border: '1px solid var(--color-primary-border)',
                lineHeight: 1.3,
              }}
            >
              <span>{item.label}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleRemoveChip(id);
                }}
                title={`Remove ${item.label}`}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--color-primary)',
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: '13px',
                  fontWeight: 700,
                  lineHeight: 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
                aria-label={`Remove ${item.label}`}
              >
                &times;
              </button>
            </span>
          );
        })}

        {/* Selected "Other" tag inside the input */}
        {otherChecked && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '2px 8px',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.78rem',
              fontWeight: 600,
              background: '#fef3c7',
              color: '#92400e',
              border: '1px solid #fde68a',
              lineHeight: 1.3,
            }}
          >
            <span>Other: {otherText.trim() || '(Please specify below)'}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleRemoveChip('other');
              }}
              title="Remove other"
              style={{
                background: 'none',
                border: 'none',
                color: '#92400e',
                cursor: 'pointer',
                padding: 0,
                fontSize: '13px',
                fontWeight: 700,
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
              }}
              aria-label="Remove other"
            >
              &times;
            </button>
          </span>
        )}

        {/* Embedded text input for direct typing or searching */}
        <input
          ref={inputRef}
          type="text"
          value={freeText}
          onChange={handleFreeTextChange}
          placeholder={hasSelections ? 'Add note or type more…' : placeholder}
          required={required && !hasSelections && !freeText.trim()}
          style={{
            border: 'none',
            outline: 'none',
            padding: '3px 0',
            fontSize: 'var(--text-sm)',
            color: 'var(--text-primary)',
            background: 'transparent',
            flex: '1 1 140px',
            minWidth: 100,
          }}
        />

        {/* Clean dropdown chevron at the right end (SVG, no icon font) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDropdownOpen(o => !o);
          }}
          aria-label="Toggle suggestions dropdown"
          style={{
            position: 'absolute',
            right: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            background: 'none',
            border: 'none',
            padding: '4px',
            cursor: 'pointer',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            style={{
              transform: dropdownOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.2s ease',
            }}
          >
            <path
              d="M2.5 4.5L6 8L9.5 4.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* ── Dropdown Choices List (attached directly under the input) ── */}
      {dropdownOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 2px)',
            left: 0,
            right: 0,
            zIndex: 1050,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 10px 24px -4px rgba(0, 0, 0, 0.14), 0 6px 10px -4px rgba(0, 0, 0, 0.06)',
            overflow: 'hidden',
          }}
        >
          {/* Search box inside dropdown */}
          <div style={{
            padding: '7px 9px',
            borderBottom: '1px solid var(--border-color-subtle)',
            background: 'var(--bg-card-hover)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}>
            <input
              ref={searchInputRef}
              type="text"
              className="form-input"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search suggestions…"
              style={{
                padding: '4px 8px',
                fontSize: '0.8rem',
                height: 28,
                borderRadius: 'var(--radius-sm)',
                flex: 1,
              }}
            />
            {hasSelections && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={handleClearAll}
                style={{ fontSize: '0.72rem', padding: '2px 8px', height: 28, color: 'var(--color-danger)' }}
              >
                Clear all
              </button>
            )}
          </div>

          {/* Categorized suggestions list */}
          <div style={{ maxHeight: 220, overflowY: 'auto', padding: '4px 0' }}>
            {filteredGroups.length === 0 ? (
              <div style={{ padding: '14px 12px', textAlign: 'center', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                No suggestions found matching "{searchQuery}"
              </div>
            ) : (
              filteredGroups.map(group => (
                <div key={group.category} style={{ marginBottom: 2 }}>
                  <div style={{
                    padding: '4px 12px',
                    fontSize: '0.67rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--text-muted)',
                    background: 'rgba(0, 0, 0, 0.02)',
                  }}>
                    {group.category}
                  </div>
                  {group.items.map(item => {
                    const isChecked = item.id === 'other' ? otherChecked : selectedIds.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '6px 12px',
                          cursor: 'pointer',
                          fontSize: 'var(--text-sm)',
                          background: isChecked ? 'var(--color-primary-light)' : 'transparent',
                          color: isChecked ? 'var(--color-primary)' : 'var(--text-primary)',
                          fontWeight: isChecked ? 600 : 400,
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={e => {
                          if (!isChecked) e.currentTarget.style.background = 'var(--bg-input)';
                        }}
                        onMouseLeave={e => {
                          if (!isChecked) e.currentTarget.style.background = 'transparent';
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleItem(item.id)}
                          style={{
                            accentColor: 'var(--color-primary)',
                            width: 15,
                            height: 15,
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ flex: 1, lineHeight: 1.35 }}>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Bottom footer */}
          <div style={{
            padding: '6px 10px',
            borderTop: '1px solid var(--border-color-subtle)',
            background: 'var(--bg-card-hover)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {selectedCount} selected
            </span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => setDropdownOpen(false)}
              style={{ fontSize: '0.74rem', padding: '3px 14px', height: 26 }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* ── "Other (Please specify)" Input Box when Other is selected ── */}
      {otherChecked && (
        <div style={{
          padding: '8px 10px',
          background: '#fffbeb',
          border: '1px solid #fef3c7',
          borderRadius: 'var(--radius-md)',
        }}>
          <label style={{
            fontSize: '0.75rem',
            fontWeight: 700,
            color: '#92400e',
            display: 'block',
            marginBottom: 5,
          }}>
            Please specify other milestone: <span style={{ color: 'var(--color-danger)' }}>*</span>
          </label>
          <input
            type="text"
            className="form-input"
            value={otherText}
            onChange={handleOtherChange}
            placeholder="Type custom milestone details…"
            required={selectedIds.length === 0}
            style={{
              background: '#ffffff',
              borderColor: '#fde68a',
              fontSize: 'var(--text-sm)',
            }}
          />
        </div>
      )}
    </div>
  );
}
