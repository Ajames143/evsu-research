import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { proposalsApi } from '../../api/proposalsApi';
import { useFetch } from '../../hooks/useFetch.js';
import { useToast } from '../../components/ui/Toast.jsx';
import { useDuplicateCheck } from '../../hooks/useDuplicateCheck.js';
import DuplicateWarning from '../../components/proposals/DuplicateWarning.jsx';

/**
 * Quick Proposal Form
 *
 * Lets any faculty member submit a research proposal at any time —
 * no open Call for Proposal is required.
 *
 * Fields:
 *   Title · Author (auto-filled) · Co-Author(s) · Start / End Date · Files
 *
 * Co-Author supports two modes per entry:
 *   internal – select from the faculty roster (linked instructor_id)
 *   external – free-text Full Name + School + Department
 *
 * The form saves a draft. The faculty member can enrich it in the full
 * editor and formally submit when a call window opens.
 */

const MAX_FILES = 5;
const ACCEPTED  = '.pdf,.doc,.docx,.xlsx,.xls';

/* ── File helpers ── */
function fileIcon(name = '') {
  const ext = name.split('.').pop().toLowerCase();
  if (ext === 'pdf')                   return { icon: 'fa-file-pdf',   color: '#e53e3e' };
  if (ext === 'doc' || ext === 'docx') return { icon: 'fa-file-word',  color: '#3b82f6' };
  if (ext === 'xls' || ext === 'xlsx') return { icon: 'fa-file-excel', color: '#16a34a' };
  return { icon: 'fa-file', color: 'var(--text-muted)' };
}

function fmtSize(bytes) {
  if (!bytes) return '';
  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

/* ── Styled tab pill ── */
function TypeTab({ label, icon, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '6px 14px', border: 'none', borderRadius: 'var(--radius-full)',
        cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600,
        transition: 'all 0.18s',
        background: active ? 'var(--color-primary)' : 'transparent',
        color:      active ? '#fff' : 'var(--text-muted)',
      }}
    >
      <i className={`fas ${icon}`} style={{ fontSize: '0.75rem' }} />
      {label}
    </button>
  );
}

/* ── Co-Author row ── */
function CoAuthorRow({ ca, index, onUpdate, onRemove, facultyList }) {
  const [mode, setMode] = useState(ca.mode || 'internal');

  const switchMode = (m) => {
    setMode(m);
    onUpdate(index, { mode: m, name: '', instructor_id: null, email: null, school: '', department: '' });
  };

  const handleFacultySelect = (e) => {
    const id = Number(e.target.value);
    if (!id) {
      onUpdate(index, { name: '', instructor_id: null, email: null });
      return;
    }
    const f = (facultyList || []).find(f => f.id === id);
    if (f) {
      onUpdate(index, {
        mode:          'internal',
        name:          `${f.first_name} ${f.last_name}`,
        instructor_id: f.id,
        email:         f.email || null,
        school:        '',
        department:    '',
      });
    }
  };

  const handleExtField = (field, val) => onUpdate(index, { [field]: val });

  // Sort faculty alphabetically for the dropdown
  const sortedFaculty = [...(facultyList || [])].sort((a, b) =>
    `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`)
  );

  return (
    <div style={{
      border: '1px solid var(--border-color)',
      borderRadius: 'var(--radius-lg)',
      padding: '14px 16px',
      background: 'var(--bg-body)',
    }}>
      {/* Header: mode tabs + remove */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 12 }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginRight: 4, fontWeight: 600 }}>
          Co-Author {index + 1}:
        </span>
        <div style={{
          display: 'flex', gap: 2, padding: '3px',
          background: 'var(--bg-surface, #f4f4f5)',
          borderRadius: 'var(--radius-full)', border: '1px solid var(--border-color)',
        }}>
          <TypeTab label="Internal Faculty" icon="fa-university" active={mode === 'internal'} onClick={() => switchMode('internal')} />
          <TypeTab label="External"         icon="fa-globe"      active={mode === 'external'} onClick={() => switchMode('external')} />
        </div>
        <button
          type="button" onClick={() => onRemove(index)} title="Remove co-author"
          style={{
            marginLeft: 'auto', background: 'none', border: 'none',
            cursor: 'pointer', color: 'var(--text-muted)', fontSize: '0.9rem', padding: 4,
          }}
          onMouseEnter={e => e.currentTarget.style.color = 'var(--color-danger)'}
          onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
        >
          <i className="fas fa-times-circle" />
        </button>
      </div>

      {/* ── INTERNAL — plain dropdown ── */}
      {mode === 'internal' && (
        <div>
          <div style={{ position: 'relative' }}>
            <i className="fas fa-chalkboard-teacher" style={{
              position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)',
              color: 'var(--color-primary)', fontSize: '0.8rem', pointerEvents: 'none', opacity: 0.75,
            }} />
            <select
              className="form-input"
              value={ca.instructor_id || ''}
              onChange={handleFacultySelect}
              style={{ paddingLeft: 32, cursor: 'pointer' }}
            >
              <option value="">— Select Faculty Member —</option>
              {sortedFaculty.map(f => (
                <option key={f.id} value={f.id}>
                  {f.last_name}, {f.first_name}
                  {f.department ? ` — ${f.department}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Selected faculty chip */}
          {ca.instructor_id && (
            <div style={{
              marginTop: 8, display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 12px', borderRadius: 'var(--radius-md)',
              background: 'var(--color-primary-light)',
              border: '1px solid color-mix(in srgb, var(--color-primary) 20%, transparent)',
              fontSize: '0.8rem',
            }}>
              <span style={{
                width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                background: 'var(--color-primary)', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.65rem', fontWeight: 700,
              }}>
                {ca.name?.split(' ').map(n => n[0]).slice(0, 2).join('')}
              </span>
              <div>
                <div style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{ca.name}</div>
                {ca.email && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{ca.email}</div>}
              </div>
              <i className="fas fa-circle-check" style={{ marginLeft: 'auto', color: 'var(--color-primary)', fontSize: '0.9rem' }} />
            </div>
          )}
        </div>
      )}

      {/* ── EXTERNAL mode ── */}
      {mode === 'external' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Full Name */}
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
              Full Name <span style={{ color: 'var(--color-danger)' }}>*</span>
            </label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Dr. Juan dela Cruz"
              value={ca.name || ''}
              onChange={e => handleExtField('name', e.target.value)}
            />
          </div>

          {/* School + Department side-by-side */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                School / University
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Visayas State University"
                value={ca.school || ''}
                onChange={e => handleExtField('school', e.target.value)}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>
                Department / College
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. College of Engineering"
                value={ca.department || ''}
                onChange={e => handleExtField('department', e.target.value)}
              />
            </div>
          </div>

          {/* Affiliation preview */}
          {(ca.school || ca.department) && (
            <div style={{
              fontSize: '0.75rem', color: 'var(--text-muted)',
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 10px', background: 'var(--bg-surface, #f4f4f5)',
              borderRadius: 'var(--radius-md)',
            }}>
              <i className="fas fa-globe" style={{ color: 'var(--color-primary)', fontSize: '0.7rem' }} />
              <span>
                Affiliation: <b style={{ color: 'var(--text-secondary)' }}>
                  {[ca.department, ca.school].filter(Boolean).join(', ')}
                </b>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Type metadata ── */
const TYPE_META = {
  proposal: {
    label:       'Research Proposal',
    labelPlural: 'Research Proposals',
    icon:        'fa-file-lines',
    submissionType: 'proposal',
    listView:    'proposals',
    bannerText:  'This creates a draft proposal that appears in your Research Proposals list.',
    toastMsg:    'Proposal saved as draft!',
  },
  complete_paper: {
    label:       'Complete Paper',
    labelPlural: 'Complete Papers',
    icon:        'fa-file-circle-check',
    submissionType: 'complete_paper',
    listView:    'complete-papers',
    bannerText:  'This creates a draft complete paper that appears in your Complete Papers list.',
    toastMsg:    'Complete paper saved as draft!',
  },
};

/* ── Main Form ── */
export default function QuickProposalForm({ type = 'proposal' }) {
  const meta = TYPE_META[type] || TYPE_META.proposal;
  const { user }  = useAuth();
  const navigate  = useNavigate();
  const toast     = useToast();
  const fileRef   = useRef();

  const { data: facultyData } = useFetch('/faculty?per_page=300');
  const facultyList = facultyData?.data || [];

  const [title,      setTitle]      = useState('');
  const [startDate,  setStartDate]  = useState('');
  const [endDate,    setEndDate]    = useState('');
  const [coAuthors,  setCoAuthors]  = useState([]);
  const [files,      setFiles]      = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState('');

  // Duplicate / similar-title detection
  const { duplicates, checking: dupChecking } = useDuplicateCheck(title);
  const [dupDismissed, setDupDismissed] = useState(false);
  // Reset dismissal whenever the user changes the title
  useEffect(() => { setDupDismissed(false); }, [title]);
  const dupBlocked = duplicates.length > 0 && !dupDismissed;

  /* Co-author helpers */
  const addCoAuthor    = () =>
    setCoAuthors(prev => [...prev, { mode: 'internal', name: '', instructor_id: null, email: null, school: '', department: '' }]);
  const removeCoAuthor = (i) => setCoAuthors(prev => prev.filter((_, idx) => idx !== i));
  const updateCoAuthor = (i, patch) =>
    setCoAuthors(prev => prev.map((ca, idx) => idx === i ? { ...ca, ...patch } : ca));

  /* File helpers */
  const addFiles   = (newFiles) => setFiles(prev => [...prev, ...Array.from(newFiles)].slice(0, MAX_FILES));
  const removeFile = (i)         => setFiles(prev => prev.filter((_, idx) => idx !== i));
  const onDrop     = (e)         => { e.preventDefault(); addFiles(e.dataTransfer.files); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!title.trim()) { setError('Title is required.'); return; }
    // Block submission (not draft save) when duplicates found and not dismissed
    if (dupBlocked) {
      setError('Please review the potential duplicate submissions before continuing.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title',           title.trim());
      fd.append('submission_type', meta.submissionType);
      if (startDate) fd.append('start_date', startDate);
      if (endDate)   fd.append('end_date',   endDate);

      const validCoAuthors = coAuthors
        .filter(ca => ca.name?.trim())
        .map(ca => ({
          name:          ca.name.trim(),
          instructor_id: ca.instructor_id || null,
          email:         ca.email || null,
          affiliation:   ca.mode === 'external'
            ? [ca.department, ca.school].filter(Boolean).join(', ')
            : null,
        }));

      if (validCoAuthors.length) {
        fd.append('co_authors', JSON.stringify(validCoAuthors));
      }

      for (const file of files) fd.append('documents', file);

      const { data } = await proposalsApi.quickCreate(fd);
      toast.success(meta.toastMsg);
      navigate(`/research/${data.id}`);
    } catch (err) {
      setError(err.response?.data?.error || `Failed to save ${meta.label.toLowerCase()}. Please try again.`);
      setSubmitting(false);
    }
  };

  const authorName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.name || 'You';

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">
            <i className={`fas ${meta.icon}`} style={{ marginRight: 10, color: 'var(--color-primary)' }} />
            Submit New {meta.label}
          </h1>
          <p className="content__subtitle">
            Submit a {meta.label.toLowerCase()} anytime — no open Call for Proposal required.
            Saved as a <strong>draft</strong>; enrich it and formally submit when a call opens.
          </p>
        </div>
      </div>

      {/* Info banner */}
      <div style={{
        display: 'flex', alignItems: 'flex-start', gap: 12,
        padding: '13px 18px', borderRadius: 'var(--radius-lg)',
        background: 'var(--color-primary-light)',
        border: '1px solid color-mix(in srgb, var(--color-primary) 25%, transparent)',
        marginBottom: 'var(--space-6)', fontSize: '0.875rem', color: 'var(--color-primary)',
      }}>
        <i className="fas fa-circle-info" style={{ fontSize: '1rem', marginTop: 2, flexShrink: 0 }} />
        <span>
          {meta.bannerText}{' '}
          Open it later to add more details and formally submit when a Call for Proposal opens.
        </span>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="card" style={{ padding: 'var(--space-8)', maxWidth: 800, margin: '0 auto' }}>

          {error && (
            <div style={{
              padding: '12px 16px', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-5)',
              background: '#fff5f5', border: '1px solid var(--color-danger)',
              color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.875rem',
            }}>
              <i className="fas fa-exclamation-circle" />
              {error}
            </div>
          )}

          {/* ── Title ── */}
          <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
            <label className="form-label" htmlFor="qp-title">
              Title <span style={{ color: 'var(--color-danger)' }}>*</span>
            </label>
            <input
              id="qp-title"
              type="text"
              className="form-input"
              placeholder="Enter the full research title…"
              value={title}
              onChange={e => setTitle(e.target.value)}
              required
              disabled={submitting}
              style={dupBlocked ? { borderColor: '#f59e0b', boxShadow: '0 0 0 3px rgba(245,158,11,0.15)' } : undefined}
            />
            <DuplicateWarning
              duplicates={duplicates}
              checking={dupChecking}
              dismissed={dupDismissed}
              onDismiss={() => setDupDismissed(true)}
            />
          </div>

          {/* ── Author (read-only) ── */}
          <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
            <label className="form-label">Author</label>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 14px', borderRadius: 'var(--radius-md)',
              background: 'var(--bg-body)', border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)', fontSize: '0.875rem',
            }}>
              <i className="fas fa-user-tie" style={{ color: 'var(--color-primary)', opacity: 0.8 }} />
              <span style={{ fontWeight: 600 }}>{authorName}</span>
              <span style={{
                marginLeft: 'auto', fontSize: '0.72rem', fontWeight: 600,
                padding: '3px 10px', borderRadius: 'var(--radius-full)',
                background: 'var(--color-primary-light)', color: 'var(--color-primary)',
              }}>Lead Author</span>
            </div>
          </div>

          {/* ── Co-Author(s) ── */}
          <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <label className="form-label" style={{ margin: 0 }}>
                Co-Author(s)
                <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-muted)', marginLeft: 6 }}>
                  (optional)
                </span>
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={addCoAuthor}
                  disabled={submitting}
                  style={{ gap: 6 }}
                >
                  <i className="fas fa-user-plus" />
                  Add Co-Author
                </button>
              </div>
            </div>

            {coAuthors.length === 0 && (
              <div style={{
                padding: '20px', textAlign: 'center',
                border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-lg)',
                color: 'var(--text-muted)', fontSize: '0.85rem',
              }}>
                <i className="fas fa-users" style={{ fontSize: '1.4rem', display: 'block', marginBottom: 6, opacity: 0.3 }} />
                No co-authors added yet.
                <br />
                <button type="button" onClick={addCoAuthor} style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: 'var(--color-primary)', fontWeight: 600, fontSize: '0.85rem', padding: 0, marginTop: 4,
                }}>
                  + Add one
                </button>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {coAuthors.map((ca, i) => (
                <CoAuthorRow
                  key={i}
                  ca={ca}
                  index={i}
                  onUpdate={updateCoAuthor}
                  onRemove={removeCoAuthor}
                  facultyList={facultyList}
                />
              ))}
            </div>
          </div>

          {/* ── Date range ── */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="qp-start">Start Date</label>
              <input
                id="qp-start" type="date" className="form-input"
                value={startDate} onChange={e => setStartDate(e.target.value)} disabled={submitting}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="qp-end">End Date</label>
              <input
                id="qp-end" type="date" className="form-input"
                min={startDate || undefined}
                value={endDate} onChange={e => setEndDate(e.target.value)} disabled={submitting}
              />
            </div>
          </div>

          {/* ── Files ── */}
          <div className="form-group" style={{ marginBottom: 'var(--space-6)' }}>
            <label className="form-label">
              Files
              <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-muted)', marginLeft: 6 }}>
                PDF, Word, Excel — up to {MAX_FILES} files
              </span>
            </label>

            {/* Drop zone */}
            <div
              onDragOver={e => e.preventDefault()}
              onDrop={onDrop}
              onClick={() => !submitting && fileRef.current?.click()}
              style={{
                border: '2px dashed var(--border-color)', borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-6)', textAlign: 'center',
                cursor: submitting ? 'default' : 'pointer',
                background: 'var(--bg-body)', transition: 'border-color 0.2s, background 0.2s',
                marginBottom: files.length ? 'var(--space-3)' : 0,
              }}
              onMouseEnter={e => { if (!submitting) { e.currentTarget.style.borderColor = 'var(--color-primary)'; e.currentTarget.style.background = 'var(--color-primary-light)'; }}}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-color)'; e.currentTarget.style.background = 'var(--bg-body)'; }}
            >
              <i className="fas fa-cloud-arrow-up" style={{ fontSize: '2rem', color: 'var(--text-muted)', opacity: 0.5, marginBottom: 8, display: 'block' }} />
              <div style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Drop files here or <span style={{ color: 'var(--color-primary)' }}>browse</span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                PDF · DOC · DOCX · XLS · XLSX — max {MAX_FILES} files
              </div>
              <input
                ref={fileRef} type="file" multiple accept={ACCEPTED}
                style={{ display: 'none' }}
                onChange={e => addFiles(e.target.files)}
              />
            </div>

            {/* Attached list */}
            {files.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {files.map((f, i) => {
                  const { icon, color } = fileIcon(f.name);
                  return (
                    <div key={i} style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 14px', borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)', background: '#fff',
                    }}>
                      <i className={`fas ${icon}`} style={{ color, fontSize: '1.25rem', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.875rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {f.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{fmtSize(f.size)}</div>
                      </div>
                      <button
                        type="button" onClick={() => removeFile(i)} disabled={submitting}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}
                        title="Remove file"
                        onMouseEnter={e => e.currentTarget.style.color = 'var(--color-danger)'}
                        onMouseLeave={e => e.currentTarget.style.color = 'var(--text-muted)'}
                      >
                        <i className="fas fa-times" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── Actions ── */}
          <div style={{
            display: 'flex', gap: 12, justifyContent: 'flex-end',
            borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)',
          }}>
            <button
              type="button" className="btn btn--ghost"
              onClick={() => navigate(`/research/hub?view=${meta.listView}`)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit" className="btn btn--primary"
              disabled={submitting || !title.trim() || dupBlocked}
              title={dupBlocked ? 'Review the potential duplicate warnings above before saving' : undefined}
              style={{ gap: 8, minWidth: 145 }}
            >
              {submitting ? (
                <><div className="spinner spinner--sm" /> Saving…</>
              ) : dupBlocked ? (
                <><i className="fas fa-triangle-exclamation" /> Duplicate Warning</>
              ) : (
                <><i className="fas fa-floppy-disk" /> Save as Draft</>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
