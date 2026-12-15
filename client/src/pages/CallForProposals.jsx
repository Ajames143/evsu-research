import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { callSchedulesApi } from '../api/callSchedulesApi';
import { useAuth } from '../contexts/AuthContext.jsx';
import { canFileResearch } from '../utils/researchFiling.js';
import { useFetch } from '../hooks/useFetch.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { SUBMISSION_TYPES, QUARTERS, cycleYearOptions } from '../utils/constants.js';
import { useOrgUnits } from '../hooks/useOrgUnits.js';
import { formatDay, formatDayRange, formatDateTime, deadlineStatus, DEADLINE_TONE_COLOR } from '../utils/callSchedule.js';
import LoadError from '../components/ui/LoadError.jsx';

const currentYear = new Date().getFullYear();

const PENDING_STAGES = ['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred'];

function DeadlineChip({ status }) {
  if (!status) return null;
  return (
    <span style={{
      fontSize: 'var(--text-xs)', fontWeight: 600, color: DEADLINE_TONE_COLOR[status.tone],
      whiteSpace: 'nowrap',
    }}>
      <i className={`fas ${status.tone === 'closed' ? 'fa-lock' : 'fa-clock'}`} /> {status.label}
    </span>
  );
}

/**
 * One host cell's list — campuses in the Host Campus column, schools in the
 * Institution column. One per line: these are separate names, not a sentence.
 */
function HostItems({ items }) {
  const list = (items || []).filter(Boolean);
  if (list.length === 0) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {list.map(name => <div key={name}>{name}</div>)}
    </div>
  );
}


/* ── One row: a (quarter × category) window, published or not ─────────────── */

function ScheduleRow({ leading, first, span, year, quarter, type, role, canFile, navigate, schedule, shared, today, onEdit, onDelete }) {
  const isFaculty = role === 'faculty';
  const isManager = role === 'admin' || role === 'coordinator';
  const canSetSchedule = role === 'admin';
  const base = `/proposals?cycle_year=${year}&quarter=${quarter}&submission_type=${type}`;

  // Faculty results are already scoped to their own proposals server-side
  // (routes/proposals.js), so for faculty this list literally *is* "my
  // submissions this quarter" — no extra filtering needed on the client.
  // Only faculty read the rows themselves ("did I submit?"); every other role
  // uses meta.total alone, so don't pull five records to render a number.
  const { data, loading, error } = useFetch(`${base}&per_page=${isFaculty ? 5 : 1}`);
  const rows = data?.data || [];
  const total = data?.meta?.total ?? null;

  // Managers care about volume, not a row preview — fetch an accurate
  // pending count via the same comma-separated stage filter routes/proposals.js
  // already supports, rather than counting off the (possibly truncated) preview.
  const { data: pendingData } = useFetch(isManager ? `${base}&stage=${PENDING_STAGES.join(',')}&per_page=1` : null);
  const pendingCount = pendingData?.meta?.total ?? 0;

  const submitUrl = `/research/create?type=${type}&cycle_year=${year}&quarter=${quarter}`;
  const status = deadlineStatus(schedule?.deadline_date, today);
  const closed = status?.tone === 'closed';
  // Filing needs a published call that hasn't closed — a quarter nobody has
  // called for is refused by the API just as firmly as a lapsed deadline.
  const windowOpen = Boolean(schedule?.is_published) && !closed;

  // A spanned cell shows the quarter's shared value; an unspanned one shows
  // this row's own (or an em dash when the window isn't scheduled).
  const deadline = span?.deadline ? shared?.deadline_date : schedule?.deadline_date;
  const campuses = span?.campus ? shared?.host_campuses : schedule?.host_campuses;
  const institutions = span?.institution ? shared?.host_institutions : schedule?.host_institutions;
  const sharedStatus = deadlineStatus(shared?.deadline_date, today);

  return (
    <tr>
      {/* The Quarter cell, spanned across this quarter's rows — passed in by
          CalendarTable and rendered only by the first row of the group. */}
      {leading}

      <td style={{ fontWeight: 600 }}>
        {SUBMISSION_TYPES[type]}
        {schedule && !schedule.is_published && (
          <span style={{ marginLeft: 6, fontSize: 'var(--text-xs)', color: 'var(--color-warning)', fontWeight: 600 }}>Draft</span>
        )}
        {schedule?.scheduled_send_at && !schedule.sent_at && (
          <span
            style={{ marginLeft: 6, fontSize: 'var(--text-xs)', color: 'var(--color-info, var(--color-primary))', fontWeight: 600 }}
            title={`Sends ${formatDateTime(schedule.scheduled_send_at)}`}
          >
            <i className="fas fa-clock" /> Scheduled
          </span>
        )}
      </td>

      <td>
        <div style={{ whiteSpace: 'nowrap' }}>
          {schedule
            ? formatDayRange(schedule.activity_start, schedule.activity_end)
            : <span style={{ color: 'var(--text-muted)' }}>No call published yet</span>}
        </div>
        {schedule?.notes && (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{schedule.notes}</div>
        )}
      </td>

      {/* Deadline and Host: one spanned cell for the quarter when its
          activities agree, otherwise this row's own value. */}
      {(!span?.deadline || first) && (
        <td rowSpan={span?.deadline ? span.rows : undefined} style={{ whiteSpace: 'nowrap', verticalAlign: 'top' }}>
          {deadline ? (
            <>
              <div>{formatDay(deadline)}</div>
              <DeadlineChip status={span?.deadline ? sharedStatus : status} />
            </>
          ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
        </td>
      )}

      {(!span?.campus || first) && (
        <td rowSpan={span?.campus ? span.rows : undefined} style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', verticalAlign: 'top', minWidth: 140 }}>
          <HostItems items={campuses} />
        </td>
      )}

      {(!span?.institution || first) && (
        <td rowSpan={span?.institution ? span.rows : undefined} style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', verticalAlign: 'top', minWidth: 180 }}>
          <HostItems items={institutions} />
        </td>
      )}

      {/* Status — the same column for everyone, answering the question each
          role actually brings to this page: faculty "did I submit?", managers
          "what needs me?", everyone else "how busy was this window?". */}
      <td style={{ fontSize: 'var(--text-sm)' }}>
        {loading ? <span style={{ color: 'var(--text-muted)' }}>…</span> : error ? <span style={{ color: 'var(--color-danger)' }} title={error}><i className="fas fa-circle-exclamation" /> Couldn't load</span> : isFaculty ? (
          rows.length === 0
            ? <span style={{ color: 'var(--text-muted)' }}>No entry yet</span>
            : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                {rows.map(p => (
                  <Link key={p.id} to={`/research/${p.id}`} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', textDecoration: 'none', color: 'inherit' }}>
                    <span style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
                    <StatusBadge kind="stage" status={p.stage} submissionType={p.submission_type} />
                  </Link>
                ))}
              </div>
            )
        ) : total > 0 ? (
          <>
            <div>{total} {total === 1 ? 'entry' : 'entries'}</div>
            {isManager && (
              pendingCount > 0
                ? <span style={{ color: 'var(--color-warning)', fontWeight: 600, fontSize: 'var(--text-xs)' }}>{pendingCount} awaiting review</span>
                : <span style={{ color: 'var(--color-success)', fontWeight: 600, fontSize: 'var(--text-xs)' }}>All caught up</span>
            )}
          </>
        ) : <span style={{ color: 'var(--text-muted)' }}>No entries yet</span>}
      </td>

      <td>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', justifyContent: 'flex-end' }}>
          {canFile && (
            // This is the way into the submission form (faculty, or an admin or
            // coordinator with a faculty profile — utils/researchFiling.js): the window picked here
            // is what the form is filed against and is fixed from there on.
            // The API applies the same rule (utils/callWindow.js), so the
            // button reflects it rather than being it.
            <button
              className={`btn btn--sm ${windowOpen ? 'btn--primary' : 'btn--ghost'}`}
              onClick={() => navigate(submitUrl)}
              disabled={!windowOpen}
              title={
                closed ? `Submissions closed on ${formatDay(schedule.deadline_date)}.`
                  : !windowOpen ? 'No call has been published for this window yet.'
                    : undefined
              }
            >
              <i className={`fas ${windowOpen ? 'fa-paper-plane' : 'fa-lock'}`} />{' '}
              {closed ? 'Closed' : windowOpen ? 'Submit' : 'No Call'}
            </button>
          )}
          {isManager && pendingCount > 0 && (
            <Link to="/reviews" className="btn btn--ghost btn--sm" title="Open the review queue">
              <i className="fas fa-clipboard-check" /> Review
            </Link>
          )}
          {canSetSchedule && schedule && (
            <>
              <button type="button" className="btn btn--warning btn--icon btn--sm" title="Edit schedule" onClick={() => onEdit(year, quarter, type, schedule)}>
                <i className="fas fa-pen-to-square" />
              </button>
              <button
                type="button"
                className="btn btn--danger btn--icon btn--sm"
                title="Delete schedule"
                onClick={() => onDelete(schedule)}
              >
                <i className="fas fa-trash" />
              </button>
            </>
          )}
        </div>
      </td>
    </tr>
  );
}

/* ── The calendar: every cycle, quarter by quarter, in one table ──────────── */

/**
 * One table for the whole calendar, grouped by cycle year and then quarter.
 *
 * Cycle Year and Quarter are spanned cells — a year covers all its quarters'
 * rows, a quarter covers its activities — so each is written once however many
 * rows sit under it. Deadline and Host span the same way when a quarter's
 * activities agree on them, and drop to per-row values when they don't.
 *
 * Spans cannot cross a <tbody>, so a year is one tbody rather than a tbody per
 * quarter.
 */
function CalendarTable({ years, quarters, byYearQuarter, submissionType, today, role, canFile, navigate, onEdit, onDelete }) {
  // Proposal calls and paper calls have separate screens, so a quarter only
  // needs the row for the active track.
  const types = [submissionType];

  return (
    <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
      <table className="table">
        <thead>
          <tr>
            <th>Cycle Year</th>
            <th>Quarter</th>
            <th>Activities</th>
            <th>Dates</th>
            <th>Deadline of Submission</th>
            <th>Host Campus</th>
            <th>Host School</th>
            <th>Status</th>
            <th style={{ width: 1, whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>

        {years.map(year => {
          const byQuarter = byYearQuarter[year] || {};

          const groups = quarters.map(([quarter, label]) => {
            const list = byQuarter[quarter] || [];
            const byType = Object.fromEntries(list.map(s => [s.submission_type, s]));
            const published = list.length > 0;

            // Span a shared value only when every row in the group has a
            // schedule and they agree: spanning across a row that reads "no
            // call published yet" would claim a deadline that row doesn't have.
            const complete = types.every(t => byType[t]);
            const shared = sharedFacts(list);

            return {
              quarter, label, byType, published, shared,
              rows: published ? types.length : 1,
              span: {
                deadline: complete && !!shared.deadline_date,
                campus: complete && !!shared.host_campuses,
                institution: complete && !!shared.host_institutions,
                rows: types.length,
              },
            };
          });

          const yearRows = groups.reduce((n, g) => n + g.rows, 0);
          let yearCellPlaced = false;

          const yearCell = (
            <td
              rowSpan={yearRows}
              style={{ verticalAlign: 'top', background: 'var(--bg-input)', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}
            >
              {year}
            </td>
          );

          return (
            <tbody key={year}>
              {groups.map(group => {
                const quarterCell = (
                  <td
                    rowSpan={group.rows}
                    style={{ verticalAlign: 'top', background: 'var(--bg-input)', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}
                  >
                    {group.label}
                  </td>
                );

                // The year cell rides along with the first row rendered for
                // this year, whichever quarter that turns out to be.
                const takeYearCell = () => {
                  if (yearCellPlaced) return null;
                  yearCellPlaced = true;
                  return yearCell;
                };

                if (!group.published) {
                  return (
                    <tr key={group.quarter}>
                      {takeYearCell()}
                      {quarterCell}
                      <td colSpan={7} style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                        No call published yet
                      </td>
                    </tr>
                  );
                }

                return types.map((type, i) => {
                  const leading = i === 0
                    ? <>{takeYearCell()}{quarterCell}</>
                    : null;

                  return (
                    <ScheduleRow
                      key={`${group.quarter}-${type}`}
                      leading={leading}
                      first={i === 0}
                      span={group.span}
                      year={year}
                      quarter={group.quarter}
                      type={type}
                      role={role}
                      canFile={canFile}
                      navigate={navigate}
                      schedule={group.byType[type]}
                      shared={group.shared}
                      today={today}
                      onEdit={onEdit}
                      onDelete={onDelete}
                    />
                  );
                });
              })}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}


/**
 * The deadline and host a quarter's activities agree on. In the circulated
 * call these are quarter-level facts — both activities share one deadline and
 * one host campus — so printing them on every row says the same thing twice.
 * A value only counts as shared when every published row in the quarter
 * matches; otherwise it stays null and each row states its own.
 */
function sharedFacts(list) {
  if (!list.length) return {};
  const agreed = (field) => {
    const first = list[0][field] || null;
    return list.every(s => (s[field] || null) === first) ? first : null;
  };
  // The host lists are arrays, so agreement is compared by content; an empty
  // list never counts as shared (there is nothing to span).
  const agreedList = (field) => {
    const key = (s) => JSON.stringify(s[field] || []);
    const first = list[0][field] || [];
    return first.length && list.every(s => key(s) === key(list[0])) ? first : null;
  };
  return {
    deadline_date: agreed('deadline_date'),
    host_campuses: agreedList('host_campuses'),
    host_institutions: agreedList('host_institutions'),
  };
}


/* ── Manager schedule editor ──────────────────────────────────────────────── */

/**
 * A repeatable list of host names — campuses, or schools/institutions.
 *
 * Rendered as one input per entry with its own remove button, plus an add
 * button underneath. `options` turns the inputs into selects (used for the
 * fixed campus list); without it they are free text, since school and college
 * names aren't a closed set. An empty list shows a single blank entry so the
 * field is never a bare button.
 */
function HostList({ label, items, onChange, options, addLabel, placeholder }) {
  const rows = items.length ? items : [''];

  const setAt = (i, value) => onChange(rows.map((v, idx) => (idx === i ? value : v)));
  const removeAt = (i) => onChange(rows.filter((_, idx) => idx !== i));

  return (
    <div className="form-group">
      <label className="form-label">{label}</label>

      {rows.map((value, i) => (
        <div key={i} style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' }}>
          {options ? (
            <select className="form-input" value={value} onChange={e => setAt(i, e.target.value)}>
              <option value="">{placeholder}</option>
              {/* Keep a value the list doesn't offer (e.g. typed before this
                  field existed) selectable instead of silently dropping it. */}
              {!options.includes(value) && value && <option value={value}>{value}</option>}
              {options.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
          ) : (
            <input className="form-input" value={value} placeholder={placeholder} onChange={e => setAt(i, e.target.value)} />
          )}

          <button
            type="button"
            className="btn btn--ghost btn--icon"
            title={`Remove ${label.toLowerCase()}`}
            style={{ color: 'var(--color-danger)', flexShrink: 0 }}
            onClick={() => removeAt(i)}
            disabled={rows.length === 1 && !value}
          >
            <i className="fas fa-xmark" />
          </button>
        </div>
      ))}

      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => onChange([...rows, ''])}
        disabled={rows.some(v => !v.trim())}
      >
        <i className="fas fa-plus" /> {addLabel}
      </button>
    </div>
  );
}

/**
 * The first date in this form that has already lapsed, worded for the manager.
 * A field keeps whatever the stored row already had — only a date being newly
 * set (or moved) has to fall on or after today.
 */
function outdatedDates(form, existing, todayIso) {
  const today = todayIso || new Date().toISOString().slice(0, 10);
  const fields = [
    ['activity_start', 'The schedule start date'],
    ['activity_end', 'The schedule end date'],
    ['deadline_date', 'The submission deadline'],
  ];
  for (const [key, label] of fields) {
    const value = form[key];
    if (!value) continue;
    if (value === (existing?.[key] || '')) continue;   // unchanged — leave it be
    if (value < today) {
      return `${label} (${formatDay(value)}) has already passed. Pick ${formatDay(today)} or later.`;
    }
  }
  return null;
}

const emptyForm = {
  cycle_year: String(currentYear), quarter: '', submission_type: 'proposal',
  activity_start: '', activity_end: '', deadline_date: '',
  host_campuses: [], host_institutions: [],
  notes: '', is_published: true, scheduled_send_at: '',
};

/** The client's own clock, as a datetime-local value — the earliest a send can be scheduled for. */
function nowLocal() {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

function ScheduleModal({ open, onClose, target, schedules, today, onSaved }) {
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames, schoolNames } = useOrgUnits();
  const toast = useToast();
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    const s = target.schedule;
    setForm(s ? {
      cycle_year: String(s.cycle_year),
      quarter: String(s.quarter),
      submission_type: s.submission_type,
      activity_start: s.activity_start || '',
      activity_end: s.activity_end || '',
      deadline_date: s.deadline_date || '',
      host_campuses: s.host_campuses || [],
      host_institutions: s.host_institutions || [],
      notes: s.notes || '',
      is_published: !!s.is_published,
      scheduled_send_at: s.scheduled_send_at || '',
      // Opened from the header there is no quarter or activity yet; the two
      // selects below choose them. A row's Edit already knows both.
    } : {
      ...emptyForm,
      cycle_year: String(target.cycleYear || currentYear),
      quarter: target.quarter ? String(target.quarter) : '',
      submission_type: target.type || 'proposal',
    });
    setError('');
  }, [open, target]);

  // The window the two selects currently point at. Picking one that already
  // has a schedule loads it, so the single Set Schedule button edits an
  // existing window instead of silently overwriting it with a blank form.
  const picked = (schedules || []).find(s =>
    String(s.cycle_year) === String(form.cycle_year) &&
    String(s.quarter) === String(form.quarter) &&
    s.submission_type === form.submission_type
  );
  const pickedId = picked?.id ?? null;
  const choosing = !target?.schedule;   // creating, not editing a known row
  // Whether the currently-picked window's scheduled send already fired —
  // `picked` tracks the live row for both a known Edit and a freshly chosen
  // window, so this reflects reality even right after another tab's cron send.
  const sentAt = picked?.sent_at || null;

  useEffect(() => {
    if (!open || !choosing) return;
    setForm(f => ({
      ...f,
      activity_start: picked?.activity_start || '',
      activity_end: picked?.activity_end || '',
      deadline_date: picked?.deadline_date || '',
      host_campuses: picked?.host_campuses || [],
      host_institutions: picked?.host_institutions || [],
      notes: picked?.notes || '',
      is_published: picked ? !!picked.is_published : true,
      scheduled_send_at: picked?.scheduled_send_at || '',
    }));
    // Only when the *chosen window* changes — not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, choosing, pickedId, form.cycle_year, form.quarter, form.submission_type]);

  if (!target) return null;
  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  // The earliest date each picker offers: today, or the row's own stored date
  // when that is older, so an existing past window still renders its value.
  const todayIso = today || new Date().toISOString().slice(0, 10);
  const minFor = (key) => {
    const stored = picked?.[key] || '';
    return stored && stored < todayIso ? stored : todayIso;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.cycle_year) { setError('Choose a cycle year.'); return; }
    if (!form.quarter) { setError('Choose a quarter.'); return; }
    if (!form.activity_start) { setError('An activity date is required.'); return; }
    // A schedule nobody can act on is a data-entry slip, so a date already in
    // the past is refused here — unless it is the date the row was saved with,
    // which would otherwise lock a manager out of editing an old window's host
    // or notes. `today` is the server's CURDATE(), the same clock the deadline
    // is enforced against.
    const outdated = outdatedDates(form, picked, today);
    if (outdated) { setError(outdated); return; }
    setSaving(true);
    try {
      await callSchedulesApi.save({
        ...form,
        is_published: form.is_published ? 1 : 0,
      });
      toast.success('Schedule saved.');
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save the schedule.');
    } finally { setSaving(false); }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={target.schedule
        ? `${QUARTERS[form.quarter]} ${form.cycle_year} — ${SUBMISSION_TYPES[form.submission_type]}`
        : 'Set Schedule'}
      footer={
        <>
          {/* No Remove here — deleting is a row action, where it gets a
              confirmation step this footer button never had. */}
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="schedule-form" className="btn btn--primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save Schedule'}
          </button>
        </>
      }
    >
      <form id="schedule-form" onSubmit={handleSubmit}>
        <FlashMessage type="danger" message={error} onClose={() => setError('')} />

        {/* One button covers every cycle and quarter, so the window it applies
            to is chosen here. Row Edit skips this — it knows its window. */}
        {choosing && (
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="cycle_year">Cycle Year *</label>
              <select
                id="cycle_year"
                className="form-input"
                value={form.cycle_year}
                onChange={upd('cycle_year')}
                required
              >
                {cycleYearOptions(form.cycle_year).map(year => <option key={year} value={String(year)}>{year}</option>)}
              </select>

            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="quarter">Quarter *</label>
              <select id="quarter" className="form-input" value={form.quarter} onChange={upd('quarter')} required>
                <option value="">Select quarter…</option>
                {Object.entries(QUARTERS).map(([q, label]) => (
                  <option key={q} value={q}>{label}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Its own row: .form-row is a two-column grid, and a third field in
            there would sit alone under the first two. */}
        {choosing && !target?.type && (
          <div className="form-group">
            <label className="form-label" htmlFor="submission_type">Activity *</label>
            <select id="submission_type" className="form-input" value={form.submission_type} onChange={upd('submission_type')}>
              {Object.entries(SUBMISSION_TYPES).map(([type, label]) => (
                <option key={type} value={type}>{label}</option>
              ))}
            </select>
          </div>
        )}

        {choosing && form.cycle_year && form.quarter && (
          <FlashMessage
            type={picked ? 'info' : 'success'}
            autoDismiss={0}
            message={picked
              ? 'This window already has a schedule — its dates are loaded below, and saving updates it.'
              : 'No schedule yet for this window — saving creates it.'}
          />
        )}

        <div className="form-row">
          <div className="form-group">
            <label className="form-label" htmlFor="activity_start">Schedule starts *</label>
            <input id="activity_start" type="date" className="form-input" min={minFor('activity_start')} value={form.activity_start} onChange={upd('activity_start')} required />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="activity_end">Schedule ends</label>
            <input id="activity_end" type="date" className="form-input" min={form.activity_start || minFor('activity_end')} value={form.activity_end} onChange={upd('activity_end')} />
            <small className="form-hint">Leave blank for a single-day activity.</small>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="deadline_date">Deadline of submission</label>
          <input id="deadline_date" type="date" className="form-input" min={minFor('deadline_date')} max={form.activity_start || undefined} value={form.deadline_date} onChange={upd('deadline_date')} />
        </div>

        {/* Host, as the two things it actually is. A window can be hosted by
            more than one campus and by several schools, so both are lists. */}
        <HostList
          label="Host campus"
          items={form.host_campuses}
          onChange={list => setForm(f => ({ ...f, host_campuses: list }))}
          options={campusNames.map(c => `${c} Campus`)}
          addLabel="Add campus"
          placeholder="Select a campus…"
        />

        <HostList
          label="Host school"
          items={form.host_institutions}
          onChange={list => setForm(f => ({ ...f, host_institutions: list }))}
          options={schoolNames}
          addLabel="Add school"
          placeholder="Select a school…"
        />

        {(form.host_campuses.length > 0 || form.host_institutions.length > 0) && (
          <p className="form-hint" style={{ marginTop: 'calc(-1 * var(--space-2))', marginBottom: 'var(--space-4)' }}>
            Shown on the calendar as: <strong>{[...form.host_campuses, ...form.host_institutions].filter(Boolean).join(', ')}</strong>
          </p>
        )}

        <div className="form-group">
          <label className="form-label" htmlFor="notes">Notes</label>
          <input id="notes" className="form-input" value={form.notes} onChange={upd('notes')} />
        </div>

        <div className="form-group">
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={e => setForm(f => ({
                ...f,
                is_published: e.target.checked,
                // A draft can't carry a scheduled send — see domain/callSchedule.js
                // validate() — so unchecking Published drops it here too, rather
                // than leaving a value that would only surface as an error on save.
                scheduled_send_at: e.target.checked ? f.scheduled_send_at : '',
              }))}
            />
            Published — visible to faculty
          </label>
        </div>

        {form.is_published && (
          <div className="form-group">
            <label className="form-label" htmlFor="scheduled_send_at">Schedule send</label>
            <input
              id="scheduled_send_at"
              type="datetime-local"
              className="form-input"
              min={nowLocal()}
              value={form.scheduled_send_at}
              onChange={upd('scheduled_send_at')}
            />
            {sentAt ? (
              <small className="form-hint">Sent {formatDateTime(sentAt)}.</small>
            ) : form.scheduled_send_at ? (
              <small className="form-hint">Faculty will be notified (in-app and by email) at this time.</small>
            ) : (
              <small className="form-hint">Leave blank to notify faculty immediately on save.</small>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ── Page ─────────────────────────────────────────────────────────────────── */

const TRACK_UI = {
  proposal: {
    title: 'Call for Proposals',
    icon: 'fa-lightbulb',
    managerAction: 'Set Proposal Schedule',
    facultySubtitle: 'View proposal submission windows and deadlines, then start your R&D proposal.',
    managerSubtitle: 'Publish proposal windows and monitor submissions awaiting a research hearing.',
    viewerSubtitle: 'Browse proposal submission windows and activity by quarter.',
  },
  complete_paper: {
    title: 'Call for Papers',
    icon: 'fa-file-lines',
    managerAction: 'Set Paper Schedule',
    facultySubtitle: 'View completed-paper submission windows and send your study for in-house review.',
    managerSubtitle: 'Publish paper windows and monitor completed studies awaiting in-house review.',
    viewerSubtitle: 'Browse completed-paper submission windows and activity by quarter.',
  },
};

export default function CallForProposals({ submissionType = 'proposal' }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const role = user?.role;
  const canSetSchedule = role === 'admin';
  const [quarterFilter, setQuarterFilter] = useState('');   // '' = every quarter
  const [editing, setEditing] = useState(null);   // { quarter, type, schedule }
  const [confirmDelete, setConfirmDelete] = useState(null);  // schedule row
  const [deleting, setDeleting] = useState(false);

  const track = TRACK_UI[submissionType] || TRACK_UI.proposal;
  const pageTitle = canSetSchedule ? 'Set Call Schedule' : track.title;

  useEffect(() => { document.title = `${pageTitle} | EVSU RMEIMS`; }, [pageTitle]);

  // The whole calendar, every cycle: Cycle Year is a column now rather than a
  // page-level choice, so there's nothing left to scope the request by.
  const { data, refetch } = useFetch('/call-schedules');
  const schedules = useMemo(
    () => (data?.data || []).filter(s => s.submission_type === submissionType),
    [data, submissionType]
  );
  const today = data?.meta?.today;   // server CURDATE(), drives every countdown

  // Cycles that have a calendar, plus the current one so a manager can always
  // start building this year's before any row exists.
  const years = useMemo(() => {
    const set = new Set([...schedules.map(s => Number(s.cycle_year)), currentYear]);
    return [...set].sort((a, b) => a - b);
  }, [schedules]);

  const byYearQuarter = useMemo(() => {
    const map = {};
    for (const s of schedules) {
      const forYear = (map[s.cycle_year] ||= {});
      (forYear[s.quarter] ||= []).push(s);
    }
    return map;
  }, [schedules]);

  // Whether any cycle has a call in this quarter — with every year on screen
  // at once, the dropdown's hint has to look across all of them.
  const quarterHasCall = useCallback(
    (q) => years.some(y => (byYearQuarter[y]?.[q] || []).length > 0),
    [years, byYearQuarter]
  );

  // The quarters the table renders: the whole cycle, or just the selected one.
  // Filtering here rather than refetching keeps it instant and leaves the
  // dropdown able to say which quarters have a call at all.
  const quartersToShow = useMemo(
    () => Object.entries(QUARTERS).filter(([q]) => !quarterFilter || q === quarterFilter),
    [quarterFilter]
  );

  const openEditor = useCallback((cycleYear, quarter, type, schedule) => {
    setEditing({ cycleYear, quarter, type, schedule });
  }, []);

  // Deleting a published window is confirmed first — a stray click on a row
  // action shouldn't wipe a call faculty are already planning around.
  const handleDelete = useCallback(async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await callSchedulesApi.remove(confirmDelete.id);
      toast.success('Schedule removed.');
      refetch();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to remove the schedule.');
    } finally {
      setDeleting(false);
      setConfirmDelete(null);
    }
  }, [confirmDelete, refetch, toast]);

  const subtitle = role === 'faculty'
    ? track.facultySubtitle
    : canSetSchedule ? track.managerSubtitle : track.viewerSubtitle;

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <span style={{
            display: 'grid', placeItems: 'center', width: 42, height: 42,
            borderRadius: 'var(--radius-lg)', color: 'var(--color-primary)',
            background: 'var(--color-primary-light)', flexShrink: 0,
          }}>
            <i className={`fas ${track.icon}`} />
          </span>
          <div>
            <h1 className="content__title">{pageTitle}</h1>
            <p className="content__subtitle">{subtitle}</p>
          </div>
        </div>
        <div className="content__actions" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          {canSetSchedule && (
            <select
              className="form-input"
              aria-label="Schedule type"
              value={submissionType}
              onChange={event => navigate(`/research/call/${event.target.value === 'complete_paper' ? 'papers' : 'proposals'}`)}
              style={{ width: 'auto', minWidth: 170, paddingTop: 'var(--space-2)', paddingBottom: 'var(--space-2)' }}
            >
              <option value="proposal">Call for Proposals</option>
              <option value="complete_paper">Call for Papers</option>
            </select>
          )}
          {/* Quarter filter. Each option says whether that quarter has a call
              yet, so picking an empty one is a decision rather than a surprise. */}
          <select
            className="form-input"
            aria-label="Filter by quarter"
            style={{ width: 'auto', paddingTop: 'var(--space-2)', paddingBottom: 'var(--space-2)' }}
            value={quarterFilter}
            onChange={e => setQuarterFilter(e.target.value)}
          >
            <option value="">All quarters</option>
            {Object.entries(QUARTERS).map(([q, label]) => (
              <option key={q} value={q}>
                {label}{quarterHasCall(q) ? '' : ' — no call yet'}
              </option>
            ))}
          </select>

          {/* The one way in for every quarter — the window is chosen inside. */}
          {canSetSchedule && (
            <button type="button" className="btn btn--primary btn--sm" onClick={() => openEditor(null, null, submissionType, null)}>
              <i className="fas fa-calendar-plus" /> {track.managerAction}
            </button>
          )}
        </div>
      </div>

      <CalendarTable
        years={years}
        quarters={quartersToShow}
        byYearQuarter={byYearQuarter}
        submissionType={submissionType}
        today={today}
        role={role}
        canFile={canFileResearch(user)}
        navigate={navigate}
        onEdit={openEditor}
        onDelete={setConfirmDelete}
      />

      {canSetSchedule && (
        <>
          <ScheduleModal
            open={!!editing}
            onClose={() => setEditing(null)}
            target={editing}
            schedules={schedules}
            today={today}
            onSaved={refetch}
          />
          <ConfirmDialog
            open={!!confirmDelete}
            onClose={() => setConfirmDelete(null)}
            onConfirm={handleDelete}
            title="Delete this schedule?"
            message={confirmDelete
              ? `${QUARTERS[confirmDelete.quarter]} ${confirmDelete.cycle_year} — ${SUBMISSION_TYPES[confirmDelete.submission_type]} will be removed from the calendar. This cannot be undone.`
              : ''}
            confirmText="Delete"
            loading={deleting}
            danger
          />
        </>
      )}
    </div>
  );
}
