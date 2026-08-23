import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import api from '../../api/axios.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useOpenCalls } from '../../hooks/useOpenCalls.js';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx';
import { formatDayRange } from '../../utils/callSchedule.js';
import { useToast } from '../../components/ui/Toast.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { formatDay, deadlineStatus, DEADLINE_TONE_COLOR } from '../../utils/callSchedule.js';
import {
  SUBMISSION_TYPES, QUARTERS, SDG_LIST, CAMPUS_OPTIONS,
  CLUSTER_OPTIONS, PRIORITY_AGENDA_OPTIONS, SOCIOECONOMIC_OBJECTIVE_OPTIONS,
} from '../../utils/constants.js';

const MISSING_LABELS = {
  profile: 'Complete your researcher profile (name and department).',
  quarter: 'Select the cycle year and quarter.',
  author: 'Add at least a lead author.',
  title: 'Enter a research title.',
  documents: 'Attach the required file for this submission type.',
  presenter_name: 'Enter the presenter\'s name.',
  presenter_campus: 'Select the presenter\'s campus.',
  presenter_college: 'Enter the presenter\'s college.',
  endorsement: 'Attach the endorsement PDF from the college dean / external campus director.',
};

const currentYear = new Date().getFullYear();
const YEAR_OPTIONS = [currentYear, currentYear + 1];

// *Required information needed by DOST Survey on R&D Expenditure & Human
// Resources (Public Higher Education Sector)
const QUALIFICATION_OPTIONS = [
  'Doctoral Level or Equivalent',
  'Master Level or Equivalent',
  'Bachelor Level or Equivalent',
  'Short Cycle Tertiary Education',
  'Post-Secondary Non-Tertiary Education (6 months to 2 years)',
  'Highschool Diploma and Below',
];

const SPECIALIZATION_OPTIONS = [
  'Natural Science',
  'Engineering and Technology',
  'Medical and Health Sciences',
  'Agricultural Sciences',
  'Social Sciences',
  'Humanities and the Arts',
];

const TIME_SPENT_OPTIONS = ['100%', '90%', '80%', '70%', '60%', '50%', '40%', '30%', '20%', '10%'];

export default function ProposalCreate() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  // Pre-fill from the "Call for Proposals" page (?type=&cycle_year=&quarter=),
  // if present and valid — never trust these blindly since they're user-editable.
  const prefillType = Object.keys(SUBMISSION_TYPES).includes(searchParams.get('type')) ? searchParams.get('type') : 'proposal';
  const prefillYear = YEAR_OPTIONS.includes(Number(searchParams.get('cycle_year'))) ? searchParams.get('cycle_year') : String(currentYear);
  const prefillQuarter = ['1', '2', '3', '4'].includes(searchParams.get('quarter')) ? searchParams.get('quarter') : '';

  const [form, setF] = useState({
    title: '', abstract: '', objectives: '', methodology: '',
    expected_output: '', budget: '', funding_source: '',
    start_date: '', end_date: '',
    submission_type: prefillType, cycle_year: prefillYear, quarter: prefillQuarter,
    presenter_name: '', presenter_campus: '', presenter_college: '', proponents: '',
  });
  const [files, setFiles] = useState([]);
  const [endorsementFile, setEndorsementFile] = useState(null);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState([]);
  const [saving, setSaving] = useState(false);

  // SDG drill-down + agenda fields. These are now submitted (see handleSubmit):
  // they used to be collected here and silently dropped. Only SDG 1's
  // targets/indicators are populated in SDG_LIST so far — the goal is always
  // recorded, the target and indicator whenever the user can pick them.
  const [sdgNumber, setSdgNumber] = useState(null);
  const [sdgTargetCode, setSdgTargetCode] = useState(null);
  const [sdgIndicator, setSdgIndicator] = useState(null);
  const [cluster, setCluster] = useState('');
  const [priorityAgenda, setPriorityAgenda] = useState('');
  const [socioObjective, setSocioObjective] = useState('');
  const [presenters, setPresenters] = useState([]);
  const [ongoingStudy, setOngoingStudy] = useState('');
  const [publishedStudy, setPublishedStudy] = useState('');

  // Multiple presenters and co-authors — joined into the existing single
  // presenter_name/proponents fields on submit, so no backend change is
  // needed to support more than one of either. Qualification rides along
  // with each entry (add/remove keeps them in sync) but isn't backed by a
  // column yet, so it isn't submitted.
  const [presenterEntries, setPresenterEntries] = useState([{ name: '', qualification: '', specialization: '', age: '', sex: '', timeSpent: '' }]);
  const [coAuthorEntries, setCoAuthorEntries] = useState([{ name: '', qualification: '', specialization: '', age: '', sex: '', timeSpent: '' }]);

  const updPresenterName = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, name: val } : e));
  const updPresenterQualification = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, qualification: val } : e));
  const updPresenterSpecialization = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, specialization: val } : e));
  const updPresenterAge = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, age: val } : e));
  const updPresenterSex = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, sex: val } : e));
  const updPresenterTimeSpent = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, timeSpent: val } : e));
  const addPresenterEntry = () => setPresenterEntries(list => [...list, { name: '', qualification: '', specialization: '', age: '', sex: '', timeSpent: '' }]);
  const removePresenterEntry = (i) => setPresenterEntries(list => list.filter((_, idx) => idx !== i));

  const updCoAuthor = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, name: val } : e));
  const updCoAuthorQualification = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, qualification: val } : e));
  const updCoAuthorSpecialization = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, specialization: val } : e));
  const updCoAuthorAge = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, age: val } : e));
  const updCoAuthorSex = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, sex: val } : e));
  const updCoAuthorTimeSpent = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, timeSpent: val } : e));
  const addCoAuthorEntry = () => setCoAuthorEntries(list => [...list, { name: '', qualification: '', specialization: '', age: '', sex: '', timeSpent: '' }]);
  const removeCoAuthorEntry = (i) => setCoAuthorEntries(list => list.filter((_, idx) => idx !== i));

  useEffect(() => {
    api.get('/proposals/meta/presenters').then(r => setPresenters(r.data)).catch(() => { });
  }, []);

  const isProposal = form.submission_type === 'proposal';
  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  // The published call for the selected cycle year — so the quarter picker can
  // say which windows are actually open and when they close, instead of
  // offering four quarters that all look equally valid.
  const { data: callData } = useFetch('/call-schedules', { cycle_year: form.cycle_year });
  const callsForType = (callData?.data || []).filter(c => c.submission_type === form.submission_type);
  const callToday = callData?.meta?.today;
  const selectedCall = callsForType.find(c => String(c.quarter) === String(form.quarter)) || null;
  const selectedCallStatus = deadlineStatus(selectedCall?.deadline_date, callToday);

  // Which windows are accepting entries. An entry belongs to exactly one
  // published call, and that call decides the type, year and quarter — so the
  // window is chosen once, on the Call page, and is not editable here.
  const openCalls = useOpenCalls();

  // The window named by ?type=&cycle_year=&quarter=, but only if a call is
  // actually running for it — the link is user-editable and can go stale.
  const boundWindow = openCalls.windows.find(w =>
    w.submission_type === prefillType &&
    String(w.cycle_year) === String(prefillYear) &&
    String(w.quarter) === String(prefillQuarter)
  ) || null;

  // Arriving with no window named (a bookmark, a typed URL) is only
  // unambiguous when a single call is running; otherwise the researcher has
  // to say which one they are filing against.
  const soleWindow = openCalls.windows.length === 1 ? openCalls.windows[0] : null;
  const activeWindow = boundWindow || soleWindow;

  // Keep the form's copy of the window in step with the one it is bound to.
  useEffect(() => {
    if (!activeWindow) return;
    setF(f => (
      f.submission_type === activeWindow.submission_type &&
        String(f.cycle_year) === String(activeWindow.cycle_year) &&
        String(f.quarter) === String(activeWindow.quarter)
        ? f
        : {
          ...f,
          submission_type: activeWindow.submission_type,
          cycle_year: String(activeWindow.cycle_year),
          quarter: String(activeWindow.quarter),
        }
    ));
  }, [activeWindow]);

  const selectedSdg = SDG_LIST.find(s => s.number === sdgNumber) || null;
  const selectedTarget = selectedSdg?.targets.find(t => t.code === sdgTargetCode) || null;

  const selectSdg = (number) => { setSdgNumber(number); setSdgTargetCode(null); setSdgIndicator(null); };
  const selectTarget = (code) => { setSdgTargetCode(code); setSdgIndicator(null); };

  const handleSubmit = async (e, action = 'draft') => {
    e.preventDefault();
    setError(''); setMissing([]); setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      fd.append('action', action);
      // In-House Review collects presenters/co-authors as add/remove lists;
      // Proposal collects them as the plain presenter_name/proponents
      // fields already appended above via Object.entries(form).
      if (!isProposal) {
        fd.set('presenter_name', presenterEntries.filter(e => e.name.trim()).map(e => e.name).join('; '));
        fd.set('proponents', coAuthorEntries.filter(e => e.name.trim()).map(e => e.name).join('\n'));
        // Full per-person DOST Survey fields (Qualification, Specialization,
        // Age, Sex, Estimated % of Time Spent) ride along as JSON so the
        // backend can persist them individually rather than just names.
        fd.append('presenter_entries', JSON.stringify(presenterEntries));
        fd.append('co_author_entries', JSON.stringify(coAuthorEntries));
      }
      // The submitting faculty member is auto-added as lead author
      // server-side even with an empty roster — no Authors UI here anymore.
      fd.append('authors', JSON.stringify([]));

      // SDG selection, as the goal/target/indicator drill-down the form
      // collects. Previously never sent, which left proposal_sdgs empty for
      // every submission despite the table and backend handler existing.
      if (sdgNumber) {
        fd.append('sdgs', JSON.stringify([{
          number: sdgNumber,
          target_code: sdgTargetCode || null,
          indicator_code: sdgIndicator || null,
        }]));
      }

      // Agenda classifications (In-House Review track).
      if (cluster) fd.append('research_cluster', cluster);
      if (priorityAgenda) fd.append('priority_agenda', priorityAgenda);
      if (socioObjective) fd.append('socioeconomic_objective', socioObjective);
      if (ongoingStudy) fd.append('is_ongoing_study', ongoingStudy);
      if (publishedStudy) fd.append('is_published_study', publishedStudy);
      files.forEach(f => fd.append('documents', f));
      if (isProposal && endorsementFile) fd.append('endorsement', endorsementFile);

      const res = await api.post('/proposals', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const newId = res.data.id;

      toast.success(action === 'submit' ? 'Proposal submitted!' : 'Draft saved.');
      navigate(`/research/${newId}`);
    } catch (err) {
      if (err.response?.status === 422 && err.response.data?.missing) {
        setMissing(err.response.data.missing);
        setError(err.response.data.error || 'Proposal is not ready to submit.');
      } else {
        setError(err.response?.data?.error || 'Failed to save proposal.');
      }
    } finally { setSaving(false); }
  };

  const inputStyle = { width: '100%' };

  if (openCalls.loading) return <LoadingSpinner />;

  // Nothing is accepting entries, so there is no window to file against.
  // Showing the form here would only end in a rejected submission.
  if (!openCalls.hasOpenCall) {
    return (
      <div className="content animate-in">
        <div className="card empty-state">
          <i className="fas fa-lock empty-state__icon" />
          <h3 className="empty-state__title">No call is open right now</h3>
          <p className="empty-state__description">
            Submissions are accepted only while the RMEC has a call running. Watch the
            Call for Proposals page — the form opens here as soon as the next window is
            published.
          </p>
          <Link to="/research/call" className="btn btn--primary" style={{ marginTop: 'var(--space-5)' }}>
            <i className="fas fa-bullhorn" /> View Call for Proposals
          </Link>
        </div>
      </div>
    );
  }

  // Calls are running, but the link didn't say which one this entry is for and
  // more than one is open. The window sets the type, year and quarter of the
  // whole entry, so it has to be picked before the form means anything.
  if (!activeWindow) {
    return (
      <div className="content animate-in">
        <div className="content__header">
          <div>
            <h1 className="content__title">Which call are you submitting to?</h1>
            <p className="content__subtitle">
              Pick the window this entry belongs to.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {openCalls.windows.map(w => {
            const status = deadlineStatus(w.deadline_date, openCalls.today);
            return (
              <Link
                key={`${w.submission_type}-${w.cycle_year}-${w.quarter}`}
                to={`/research/create?type=${w.submission_type}&cycle_year=${w.cycle_year}&quarter=${w.quarter}`}
                className="card"
                style={{
                  padding: 'var(--space-5)', display: 'flex', alignItems: 'center',
                  gap: 'var(--space-4)', textDecoration: 'none', color: 'var(--text-primary)',
                }}
              >
                <i className="fas fa-bullhorn" style={{ fontSize: '1.25rem', color: 'var(--color-primary)' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>
                    {SUBMISSION_TYPES[w.submission_type]} · {QUARTERS[w.quarter]} {w.cycle_year}
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                    Runs {formatDayRange(w.activity_start, w.activity_end)}
                    {w.deadline_date && <> · deadline {formatDay(w.deadline_date)}</>}
                  </div>
                </div>
                {status && (
                  <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: DEADLINE_TONE_COLOR[status.tone], whiteSpace: 'nowrap' }}>
                    {status.label}
                  </span>
                )}
                <i className="fas fa-chevron-right" style={{ color: 'var(--text-muted)' }} />
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">{form.submission_type === 'complete_paper' ? 'EVSU In-House Review Submission' : 'EVSU R&D Proposal Submission'}</h1>
          <p className="content__subtitle">Fill in the details below. All fields marked * are required.</p>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {isProposal && (
        <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)', borderLeft: '3px solid var(--color-primary)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-3)' }}>
            <i className="fas fa-circle-info" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
            Instructions
          </h3>
          <ol style={{ margin: 0, paddingLeft: 'var(--space-5)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.9 }}>
            <li>Prepare the R&amp;D Research Proposal in MS Word Format. You may access the R&amp;D Proposal Form, Endorsement Form and R&amp;D Proposal Evaluation Form (for your guidance on how proposals are evaluated) here: <a href="https://drive.google.com/drive/folders/1LJHVdfWWC-Yd7ZlHD2xS8OXE-y0_wybf?usp=drive_link" target="_blank" rel="noreferrer">https://drive.google.com/drive/folders/1LJHVdfWWC-Yd7ZlHD2xS8OXE-y0_wybf?usp=drive_link</a></li>
            <li>Rename the files using this format: Surname_College_FirstFourWordsoftheTitle, and Surname_College_FirstFourWordsoftheTitle_Endorse.</li>
            <li>Upload the proposal here on or before August 21, 2026 at 11:59 PM. Late submissions will not be accepted.</li>
            <li>Make sure that the entries are correct because you will not be able to edit them after clicking "submit."</li>
            <li>If you have more than one proposal to submit, please submit another response to this Google Form for each proposal. One proposal per submission only.</li>
            <li>Please be assured that we have received your proposal once Google Form sends your email with a copy of your response. If you have not received it, please repeat the submission.</li>
            <li>Please note that the proposals submitted will be screened for completeness, duplicity, and quality.</li>
            <li>If you encounter problems in your submission, please contact Prof. Bernard Niño Q. Membrebe, MDM, Director, Research Office at <a href="mailto:bernardnino.membrebe@evsu.edu.ph">bernardnino.membrebe@evsu.edu.ph</a> or the ORD Staff at <a href="mailto:ord.staff@evsu.edu.ph">ord.staff@evsu.edu.ph</a>.</li>
          </ol>
        </div>
      )}

      {!isProposal && (
        <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)', borderLeft: '3px solid var(--color-primary)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-3)' }}>
            <i className="fas fa-circle-info" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
            Instructions
          </h3>
          <ol style={{ margin: 0, paddingLeft: 'var(--space-5)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.9 }}>
            <li>Submit ongoing (with sufficient data), completed, and published researches in PDF format.</li>
            <li>In-House Review Evaluation Forms for Best Paper Awards (for your guidance on how papers are evaluated, please note that published articles will not be part of the said award): <a href="https://docs.google.com/document/d/1JcAF-4kwgOJKbAvBhQ1QnBh3iMhtFS3A/edit?usp=drive_link&ouid=108793344171020661156&rtpof=true&sd=true" target="_blank" rel="noreferrer">https://docs.google.com/document/d/1JcAF-4kwgOJKbAvBhQ1QnBh3iMhtFS3A/edit?usp=drive_link&amp;ouid=108793344171020661156&amp;rtpof=true&amp;sd=true</a></li>
            <li>Rename the files using this format: Surname_College_FirstFourWordsoftheTitle</li>
            <li>Upload the paper here on or before August 21, 2026, at 11:59 PM. Late submissions will not be accepted.</li>
            <li>Make sure that the entries are correct because you will not be able to edit them after clicking "submit."</li>
            <li>If you have more than one paper to submit, please submit another response to this Google Form for each proposal. One proposal per submission only.</li>
            <li>Please be assured that we have received your submission once Google Form sends your email with a copy of your response. If you have not received it, please repeat the submission.</li>
            <li>Please note that the paper submitted will be screened for completeness and quality.</li>
            <li>If you encounter problems in your submission, please contact Prof. Bernard Niño Q. Membrebe, MDM, Director, Research Office at <a href="mailto:bernardnino.membrebe@evsu.edu.ph">bernardnino.membrebe@evsu.edu.ph</a> or the ORD Staff at <a href="mailto:ord.staff@evsu.edu.ph">ord.staff@evsu.edu.ph</a>.</li>
          </ol>
        </div>
      )}

      {missing.length > 0 && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-4)' }}>
          <strong>Not ready to submit yet:</strong>
          <ul style={{ margin: 'var(--space-2) 0 0', paddingLeft: 'var(--space-5)' }}>
            {missing.map(m => <li key={m}>{MISSING_LABELS[m] || m}</li>)}
          </ul>
        </div>
      )}

      <form onSubmit={e => handleSubmit(e, 'submit')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            {/* The call this entry is filed against. Chosen on the Call page
                  and fixed from here on: the window decides the submission
                  type, cycle year and quarter, and the server refuses an entry
                  filed against any other. The values ride along in `form`
                  state, which is what handleSubmit builds the FormData from. */}
            <div style={{
              display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-4)',
              padding: 'var(--space-4) var(--space-5)', marginBottom: 'var(--space-5)',
              background: 'var(--color-primary-light)', border: '1px solid var(--color-primary-border)',
              borderRadius: 'var(--radius-md)',
            }}>
              <i className="fas fa-bullhorn" style={{ fontSize: '1.25rem', color: 'var(--color-primary)' }} />
              <div style={{ flex: 1, minWidth: '14rem' }}>
                <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 2 }}>
                  Submitting to
                </div>
                <div style={{ fontWeight: 600 }}>
                  {SUBMISSION_TYPES[form.submission_type]} · {QUARTERS[form.quarter]} {form.cycle_year}
                </div>
                {selectedCall && (
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                    Runs {formatDayRange(selectedCall.activity_start, selectedCall.activity_end)}
                    {selectedCall.deadline_date && <> · deadline <strong>{formatDay(selectedCall.deadline_date)}</strong></>}
                    {selectedCallStatus && (
                      <> · <span style={{ color: DEADLINE_TONE_COLOR[selectedCallStatus.tone], fontWeight: 600 }}>{selectedCallStatus.label}</span></>
                    )}
                  </div>
                )}
              </div>
              {openCalls.windows.length > 1 && (
                <Link to="/research/create" className="btn btn--ghost btn--sm">
                  <i className="fas fa-rotate" /> Change call
                </Link>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Research Title <span style={{ color: 'var(--color-danger)' }}>*</span></label>
              <input className="form-input" style={inputStyle} value={form.title} onChange={upd('title')} required placeholder="Enter the full title of your research" />
            </div>

          </div>

          {/* Documents */}
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
              {isProposal ? 'R&D Proposal' : 'Paper for In-House Review (MS Word/PDF)'} <span style={{ color: 'var(--color-danger)' }}>*</span>
            </h3>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
              Naming sample: <code>Carnice_CAS_Radiocarbonanalysis</code>
            </p>
            <div style={{ border: '2px dashed var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-8)', textAlign: 'center' }}>
              <i className="fas fa-cloud-arrow-up" style={{ fontSize: '2rem', color: 'var(--text-muted)', display: 'block', marginBottom: 'var(--space-3)' }} />
              <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-3)' }}>
                PDF, Word, Excel, PowerPoint — max 10MB each. Required to submit {isProposal ? 'a proposal' : 'a paper'}.
              </p>
              <label className="btn btn--ghost btn--sm" style={{ cursor: 'pointer' }}>
                <i className="fas fa-folder-open" /> Browse Files
                <input type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" style={{ display: 'none' }} onChange={e => setFiles(Array.from(e.target.files))} />
              </label>
              {files.length > 0 && (
                <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {files.map((f, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                      <i className="fas fa-file" style={{ color: 'var(--color-primary)' }} /> {f.name}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Study dates + status — In-House Review (complete paper) only.
                UI only for now: On-going?/Published? aren't backed by a
                column yet, so they aren't sent on submit. */}
          {!isProposal && (
            <>
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Start Date of Study <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <input type="date" className="form-input" style={inputStyle} value={form.start_date} onChange={upd('start_date')} />
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Completion Date of Study <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                    If on-going, indicate the date today.
                  </p>
                  <input type="date" className="form-input" style={inputStyle} value={form.end_date} onChange={upd('end_date')} />
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    On-going? <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {['Yes', 'No'].map(v => (
                      <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                        <input type="radio" name="ongoingStudy" checked={ongoingStudy === v} onChange={() => setOngoingStudy(v)} />
                        {v}
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Published? <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {['Yes', 'No'].map(v => (
                      <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                        <input type="radio" name="publishedStudy" checked={publishedStudy === v} onChange={() => setPublishedStudy(v)} />
                        {v}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Presenters — Presenter #1 required, more can be added/removed */}
              {presenterEntries.map((entry, i) => (
                <div key={i} className="card" style={{ padding: 'var(--space-6)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Presenter #{i + 1} {i === 0 && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                  </h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                    Name of Presenter (Surname, First Name, M.I.)
                  </p>
                  <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                    <select className="form-input" style={inputStyle} value={entry.name} onChange={e => updPresenterName(i, e.target.value)}>
                      <option value="">Select presenter…</option>
                      {presenters.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                    </select>
                    {presenterEntries.length > 1 && (
                      <button type="button" className="btn btn--ghost btn--icon btn--sm" style={{ color: 'var(--color-danger)' }} onClick={() => removePresenterEntry(i)} title="Remove">
                        <i className="fas fa-times" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button type="button" className="btn btn--outline btn--sm" onClick={addPresenterEntry} style={{ alignSelf: 'flex-start' }}>
                <i className="fas fa-plus" /> Add Presenter
              </button>

              {/* Highest Qualifications — one section per presenter, all in
                    one card so it grows/shrinks as presenters are added/removed. */}
              <div className="card" style={{ padding: 'var(--space-6)', borderLeft: '3px solid var(--color-primary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Highest Qualifications</h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                  </p>
                </div>
                {presenterEntries.map((entry, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Presenter #{i + 1}: Highest Qualifications {i === 0 && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {QUALIFICATION_OPTIONS.map(q => (
                        <label key={q} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`presenterQualification-${i}`} checked={entry.qualification === q} onChange={() => updPresenterQualification(i, q)} />
                          {q}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Area of Specialization/Discipline — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', borderLeft: '3px solid var(--color-primary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Area of Specialization/Discipline</h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                  </p>
                </div>
                {presenterEntries.map((entry, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Presenter #{i + 1}: Area of Specialization/Discipline {i === 0 && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {SPECIALIZATION_OPTIONS.map(s => (
                        <label key={s} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`presenterSpecialization-${i}`} checked={entry.specialization === s} onChange={() => updPresenterSpecialization(i, s)} />
                          {s}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Age — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', borderLeft: '3px solid var(--color-primary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Age</h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                  </p>
                </div>
                {presenterEntries.map((entry, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Presenter #{i + 1}: Age {i === 0 && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <input type="number" className="form-input" style={inputStyle} value={entry.age} onChange={e => updPresenterAge(i, e.target.value)} min={0} />
                  </div>
                ))}
              </div>

              {/* Sex — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', borderLeft: '3px solid var(--color-primary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Sex</h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                  </p>
                </div>
                {presenterEntries.map((entry, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Presenter #{i + 1}: Sex {i === 0 && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <input className="form-input" style={inputStyle} value={entry.sex} onChange={e => updPresenterSex(i, e.target.value)} />
                  </div>
                ))}
              </div>

              {/* Estimated Percentage (%) of Time Spent in R&D — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', borderLeft: '3px solid var(--color-primary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Estimated Percentage (%) of Time Spent in Research, Innovation, and Development in a Year</h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)<br />
                    **Example:<br />
                    ***A full-time employee working 12/12 months and spending 40/40 hours per week in R&amp;D is: (12/12) x (40/40) x 10 = 100%<br />
                    ****An employee working 12/12 months and spending 20/40 hours per week in R&amp;D is: (12/12) x (20/40) x 10 = 50%<br />
                    *****An employee working 6/12 months and spending 40/40 hours per week in R&amp;D is: (6/12) x (40/40) x 10 = 50%<br />
                    ******An employee working 6/12 months and spending 20/40 hours per week in R&amp;D is: (6/12) x (20/40) x 10 = 30%
                  </p>
                </div>
                {presenterEntries.map((entry, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Presenter #{i + 1}: Estimated Percentage (%) of Time Spent in Research, Innovation, and Development in a Year {i === 0 && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)<br />
                      **Example:<br />
                      ***A full-time employee working 12/12 months and spending 40/40 hours per week in R&amp;D is: (12/12) x (40/40) x 10 = 100%<br />
                      ****An employee working 12/12 months and spending 20/40 hours per week in R&amp;D is: (12/12) x (20/40) x 10 = 50%<br />
                      *****An employee working 6/12 months and spending 40/40 hours per week in R&amp;D is: (6/12) x (40/40) x 10 = 50%<br />
                      ******An employee working 6/12 months and spending 20/40 hours per week in R&amp;D is: (6/12) x (20/40) x 10 = 30%
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {TIME_SPENT_OPTIONS.map(t => (
                        <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`presenterTimeSpent-${i}`} checked={entry.timeSpent === t} onChange={() => updPresenterTimeSpent(i, t)} />
                          {t}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Co-Authors — optional. More can be added/removed. */}
              {coAuthorEntries.map((entry, i) => (
                <div key={i} className="card" style={{ padding: 'var(--space-6)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Co-Author {i + 1} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(If not one of the Presenter/s)</span>
                  </h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                    (Surname, First Name, M.I.) *Please indicate all authors, including those from outside EVSU and their affiliations.
                  </p>
                  <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                    <input className="form-input" style={inputStyle} value={entry.name} onChange={e => updCoAuthor(i, e.target.value)} placeholder="Your answer" />
                    {coAuthorEntries.length > 1 && (
                      <button type="button" className="btn btn--ghost btn--icon btn--sm" style={{ color: 'var(--color-danger)' }} onClick={() => removeCoAuthorEntry(i)} title="Remove">
                        <i className="fas fa-times" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button type="button" className="btn btn--outline btn--sm" onClick={addCoAuthorEntry} style={{ alignSelf: 'flex-start' }}>
                <i className="fas fa-plus" /> Add Co-Author
              </button>

              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                {coAuthorEntries.map((entry, i) => (
                  <div key={i} style={i > 0 ? { borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' } : undefined}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Co-Author {i + 1} (If not one of the Presenter/s): Highest Qualifications
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {QUALIFICATION_OPTIONS.map(q => (
                        <label key={q} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`coAuthorQualification-${i}`} checked={entry.qualification === q} onChange={() => updCoAuthorQualification(i, q)} />
                          {q}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                {coAuthorEntries.map((entry, i) => (
                  <div key={i} style={i > 0 ? { borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' } : undefined}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Co-Author {i + 1} (If not one of the Presenter/s): Area of Specialization/Discipline
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {SPECIALIZATION_OPTIONS.map(s => (
                        <label key={s} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`coAuthorSpecialization-${i}`} checked={entry.specialization === s} onChange={() => updCoAuthorSpecialization(i, s)} />
                          {s}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                {coAuthorEntries.map((entry, i) => (
                  <div key={i} style={i > 0 ? { borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' } : undefined}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Co-Author {i + 1} (If not one of the Presenter/s): Age
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <input type="number" className="form-input" style={inputStyle} value={entry.age} onChange={e => updCoAuthorAge(i, e.target.value)} min={0} placeholder="Your answer" />
                  </div>
                ))}
              </div>

              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                {coAuthorEntries.map((entry, i) => (
                  <div key={i} style={i > 0 ? { borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' } : undefined}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Co-Author {i + 1} (If not one of the Presenter/s): Sex
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                    </p>
                    <input className="form-input" style={inputStyle} value={entry.sex} onChange={e => updCoAuthorSex(i, e.target.value)} placeholder="Your answer" />
                  </div>
                ))}
              </div>

              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                {coAuthorEntries.map((entry, i) => (
                  <div key={i} style={i > 0 ? { borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' } : undefined}>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-2)' }}>
                      Co-Author {i + 1} (If not one of the Presenter/s): Estimated Percentage (%) of Time Spent in Research, Innovation, and Development in a Year
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)<br />
                      **Example:<br />
                      ***A full-time employee working 12/12 months and spending 40/40 hours per week in R&amp;D is: (12/12) x (40/40) x 10 = 100%<br />
                      ****An employee working 12/12 months and spending 20/40 hours per week in R&amp;D is: (12/12) x (20/40) x 10 = 50%<br />
                      *****An employee working 6/12 months and spending 40/40 hours per week in R&amp;D is: (6/12) x (40/40) x 10 = 50%<br />
                      ******An employee working 6/12 months and spending 20/40 hours per week in R&amp;D is: (6/12) x (20/40) x 10 = 30%
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {TIME_SPENT_OPTIONS.map(t => (
                        <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`coAuthorTimeSpent-${i}`} checked={entry.timeSpent === t} onChange={() => updCoAuthorTimeSpent(i, t)} />
                          {t}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Endorsement — proposals only */}
          {isProposal && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                Endorsement from College Dean / External Campus Director (PDF) <span style={{ color: 'var(--color-danger)' }}>*</span>
              </h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                Naming sample: <code>Carnice_CAS_Radiocarbonanalysis_Endorse</code>
              </p>
              <div style={{ border: '2px dashed var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-6)', textAlign: 'center' }}>
                <label className="btn btn--ghost btn--sm" style={{ cursor: 'pointer' }}>
                  <i className="fas fa-folder-open" /> Add File
                  <input type="file" accept=".pdf" style={{ display: 'none' }} onChange={e => setEndorsementFile(e.target.files[0] || null)} />
                </label>
                {endorsementFile && (
                  <div style={{ marginTop: 'var(--space-3)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                    <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} /> {endorsementFile.name}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Presenter — proposals only */}
          {isProposal && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Presenter</h3>

              <div className="form-group">
                <label className="form-label">Name of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <select className="form-input" style={inputStyle} value={form.presenter_name} onChange={upd('presenter_name')}>
                  <option value="">Select presenter…</option>
                  {presenters.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Campus of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                  {CAMPUS_OPTIONS.map(c => (
                    <label key={c} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                      <input type="radio" name="presenter_campus" value={c} checked={form.presenter_campus === c}
                        onChange={upd('presenter_campus')} />
                      {c}
                    </label>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">College of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <input className="form-input" style={inputStyle} value={form.presenter_college} onChange={upd('presenter_college')} placeholder="e.g. College of Arts and Sciences" />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Proponents <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                <textarea className="form-input form-textarea" rows={2} style={inputStyle} value={form.proponents} onChange={upd('proponents')} placeholder="List all proponents involved in this research" />
              </div>
            </div>
          )}

          {/* Sustainable Development Goal — proposals only. Drills down
                Goal -> Target -> Indicator, one choice at each level. */}
          {isProposal && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Sustainable Development Goal</h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
                Choose 1 that fits best your paper.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginBottom: selectedSdg ? 'var(--space-5)' : 0 }}>
                {SDG_LIST.map(s => (
                  <label key={s.number} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input type="radio" name="sdg" checked={sdgNumber === s.number} onChange={() => selectSdg(s.number)} />
                    {s.label}
                  </label>
                ))}
              </div>

              {selectedSdg && (
                selectedSdg.targets.length === 0 ? (
                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    Target and indicator options for SDG {selectedSdg.number} aren't available yet.
                  </p>
                ) : (
                  <>
                    <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
                      SDG {selectedSdg.number} {selectedSdg.label} Description
                    </h4>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }}>
                      (Choose 1 that fit best your Paper)
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginBottom: selectedTarget ? 'var(--space-5)' : 0 }}>
                      {selectedSdg.targets.map(t => (
                        <label key={t.code} style={{ display: 'flex', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name="sdgTarget" style={{ marginTop: 4, flexShrink: 0 }} checked={sdgTargetCode === t.code} onChange={() => selectTarget(t.code)} />
                          <span>{t.code} {t.text}</span>
                        </label>
                      ))}
                    </div>

                    {selectedTarget && (
                      selectedTarget.indicators.length === 0 ? (
                        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          Indicator options for target {selectedTarget.code} aren't available yet.
                        </p>
                      ) : (
                        <>
                          <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
                            SDG {selectedSdg.number} {selectedSdg.label} Indicator
                          </h4>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                            {selectedTarget.indicators.map(ind => (
                              <label key={ind.code} style={{ display: 'flex', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                                <input type="radio" name="sdgIndicator" style={{ marginTop: 4, flexShrink: 0 }} checked={sdgIndicator === ind.code} onChange={() => setSdgIndicator(ind.code)} />
                                <span>{ind.code} {ind.text}</span>
                              </label>
                            ))}
                          </div>
                        </>
                      )
                    )}
                  </>
                )
              )}
            </div>
          )}

          {/* Cluster — proposals only */}
          {isProposal && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Cluster</h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
                Indicate which cluster your paper belongs to.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {CLUSTER_OPTIONS.map(c => (
                  <label key={c} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input type="radio" name="cluster" checked={cluster === c} onChange={() => setCluster(c)} />
                    {c}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Priority Agenda — proposals only */}
          {isProposal && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Priority Agenda</h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
                Indicate which EVSU Priority Agenda your paper belongs to.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {PRIORITY_AGENDA_OPTIONS.map(a => (
                  <label key={a} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input type="radio" name="priorityAgenda" checked={priorityAgenda === a} onChange={() => setPriorityAgenda(a)} />
                    {a}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Socioeconomic Objective — proposals only */}
          {isProposal && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Socioeconomic Objective</h3>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
                Socioeconomic objective that your paper contributed to. *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {SOCIOECONOMIC_OBJECTIVE_OPTIONS.map(o => (
                  <label key={o} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input type="radio" name="socioObjective" checked={socioObjective === o} onChange={() => setSocioObjective(o)} />
                    {o}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Action buttons */}
          <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            {/* The form only renders once it is bound to a running call, so
                  there is no closed-window case left to guard against here. */}
            <button type="submit" className="btn btn--primary btn--lg" disabled={saving} style={{ justifyContent: 'center' }}>
              {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</>
                : <><i className="fas fa-paper-plane" /> Submit Proposal</>}
            </button>
            <button type="button" className="btn btn--ghost btn--lg" disabled={saving} style={{ justifyContent: 'center' }} onClick={e => handleSubmit(e, 'draft')}>
              <i className="fas fa-floppy-disk" /> Save as Draft
            </button>
            <button type="button" className="btn btn--ghost btn--lg" onClick={() => navigate('/research')} style={{ justifyContent: 'center' }}>
              <i className="fas fa-times" /> Cancel
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
