import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { proposalsApi } from '../../api/proposalsApi';
import { useFetch } from '../../hooks/useFetch.js';
import { useOpenCalls } from '../../hooks/useOpenCalls.js';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx';
import { formatDayRange } from '../../utils/callSchedule.js';
import { useToast } from '../../components/ui/Toast.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { formatDay, deadlineStatus, DEADLINE_TONE_COLOR } from '../../utils/callSchedule.js';
import { SUBMISSION_TYPES, QUARTERS, FUNDING_SOURCE_LABELS } from '../../utils/constants.js';
import { useOrgUnits } from '../../hooks/useOrgUnits.js';
import { useFormOptions } from '../../hooks/useFormOptions.js';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning.js';
import { useConfirm } from '../../components/ui/ConfirmDialog.jsx';
import ClassificationSections from '../../components/proposals/ClassificationSections.jsx';
import SdgAgendaSections, { SdgAgendaPicker } from '../../components/proposals/SdgAgendaSections.jsx';
import { SDG_AGENDAS, selectSdgAgenda, agendasFromOptions } from '../../utils/sdgCatalog.js';
import { useDuplicateCheck } from '../../hooks/useDuplicateCheck.js';
import DuplicateWarning from '../../components/proposals/DuplicateWarning.jsx';

// Default instruction lists — used as fallback until the DB value loads.
const DEFAULT_INSTRUCTIONS_PROPOSAL = [
  'Prepare the R&D Research Proposal in MS Word Format. You may access the R&D Proposal Form, Endorsement Form and R&D Proposal Evaluation Form (for your guidance on how proposals are evaluated) here: https://drive.google.com/drive/folders/1LJHVdfWWC-Yd7ZlHD2xS8OXE-y0_wybf?usp=drive_link',
  'Rename the files using this format: Surname_College_FirstFourWordsoftheTitle, and Surname_College_FirstFourWordsoftheTitle_Endorse.',
  'Upload the proposal here on or before August 21, 2026 at 11:59 PM. Late submissions will not be accepted.',
  'Make sure that the entries are correct because you will not be able to edit them after clicking "submit."',
  'If you have more than one proposal to submit, please submit another response to this Google Form for each proposal. One proposal per submission only.',
  'Please be assured that we have received your proposal once Google Form sends your email with a copy of your response. If you have not received it, please repeat the submission.',
  'Please note that the proposals submitted will be screened for completeness, duplicity, and quality.',
  'If you encounter problems in your submission, please contact Prof. Bernard Niño Q. Membrebe, MDM, Director, Research Office at bernardnino.membrebe@evsu.edu.ph or the ORD Staff at ord.staff@evsu.edu.ph.',
];

const DEFAULT_INSTRUCTIONS_COMPLETE_PAPER = [
  'Submit ongoing (with sufficient data), completed, and published researches in PDF format.',
  'In-House Review Evaluation Forms for Best Paper Awards (for your guidance on how papers are evaluated, please note that published articles will not be part of the said award): https://docs.google.com/document/d/1JcAF-4kwgOJKbAvBhQ1QnBh3iMhtFS3A/edit?usp=drive_link',
  'Rename the files using this format: Surname_College_FirstFourWordsoftheTitle',
  'Upload the paper here on or before August 21, 2026, at 11:59 PM. Late submissions will not be accepted.',
  'Make sure that the entries are correct because you will not be able to edit them after clicking "submit."',
  'If you have more than one paper to submit, please submit another response to this Google Form for each proposal. One proposal per submission only.',
  'Please be assured that we have received your submission once Google Form sends your email with a copy of your response. If you have not received it, please repeat the submission.',
  'Please note that the paper submitted will be screened for completeness and quality.',
  'If you encounter problems in your submission, please contact Prof. Bernard Niño Q. Membrebe, MDM, Director, Research Office at bernardnino.membrebe@evsu.edu.ph or the ORD Staff at ord.staff@evsu.edu.ph.',
];

// ClassificationSections' selections (Cluster, Priority Agenda,
// Socioeconomic Objective), all three lists empty. Sustainable Development
// Goal is handled separately, via urdeaAgenda/sdgSelection below.
const EMPTY_CLASSIFICATION = {
  cluster_ids: [], priority_agenda_ids: [], socioeconomic_objective_ids: [],
};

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
  study_dates: 'Enter the start and completion dates of the study.',
  study_status: 'Answer whether the study is on-going and whether it is published.',
  presenter_details: 'Complete the DOST Survey answers for Presenter #1 (qualification, specialization, age, sex, time spent and source of funding).',
  type_of_research: 'Select the type of research.',
  socioeconomic_objective: 'Select the socioeconomic objective your paper contributed to.',
  urdea_agenda: 'Select the URDEA agenda your paper belongs to.',
  cluster: 'Select the cluster your paper belongs to.',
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

// Shared with InHouseReviewPanel, which reads these answers back — the radio
// values are what proposal_dost_entries.source_of_funding stores.
const FUNDING_SOURCE_OPTIONS = Object.entries(FUNDING_SOURCE_LABELS)
  .map(([value, label]) => ({ value, label }));

export default function ProposalCreate() {
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames, schoolNames } = useOrgUnits();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  // Pre-fill from the "Call for Proposals" page (?type=&cycle_year=&quarter=),
  // if present and valid — never trust these blindly since they're user-editable.
  const prefillType = Object.keys(SUBMISSION_TYPES).includes(searchParams.get('type')) ? searchParams.get('type') : 'proposal';
  const prefillYear = YEAR_OPTIONS.includes(Number(searchParams.get('cycle_year'))) ? searchParams.get('cycle_year') : String(currentYear);
  const prefillQuarter = ['1', '2', '3', '4'].includes(searchParams.get('quarter')) ? searchParams.get('quarter') : '';

  const [form, setF] = useState({
    title: '',
    budget: '', funding_source: '',
    start_date: '', end_date: '',
    submission_type: prefillType, cycle_year: prefillYear, quarter: prefillQuarter,
    presenter_name: '', presenter_campus: '', presenter_college: '', proponents: '',
  });
  const [files, setFiles] = useState([]);
  const [endorsementFile, setEndorsementFile] = useState(null);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState([]);
  // The "not ready" list sits above a long form; bring it into view when it
  // appears, since the user is down at the Submit button.
  const missingRef = useRef(null);
  useEffect(() => {
    if (missing.length) missingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [missing]);
  const [saving, setSaving] = useState(false);

  // Duplicate / similar-title detection (submit-only block; draft save stays open)
  const { duplicates: dupMatches, checking: dupChecking } = useDuplicateCheck(form.title);
  const [dupDismissed, setDupDismissed] = useState(false);
  // Reset dismissal whenever the user changes the title
  useEffect(() => { setDupDismissed(false); }, [form.title]);
  // Only block the final "Submit" action — not the draft save
  const dupBlocksSubmit = dupMatches.length > 0 && !dupDismissed;

  // Set by any edit inside the form; guards reloads and Cancel against lost work.
  const [dirty, setDirty] = useState(false);
  useUnsavedChangesWarning(dirty && !saving);
  const confirm = useConfirm();
  const leaveForm = async (to) => {
    if (dirty && !(await confirm({ title: 'Discard your changes?', message: 'You have unsaved changes on this form. Leaving now will lose them.', confirmText: 'Discard Changes', cancelText: 'Keep Editing', icon: 'fa-triangle-exclamation' }))) return;
    navigate(to);
  };

  // SDG drill-down + agenda fields, all multi-select and all backed by the
  // admin-editable form_options catalogue rather than hard-coded arrays.
  const { lists: optionLists } = useFormOptions();
  // The In-House Review form's own Type of Research / Cluster / Socioeconomic
  // Objective radio groups, backed by their own form_type='complete_paper'
  // catalogue (migration 054) — edited separately from the Proposal form's
  // lists above so the two forms never share options.
  const { lists: completePaperOptionLists } = useFormOptions({ formType: 'complete_paper' });
  // The agenda -> target -> indicator tables, from each form's editable
  // catalogue (migration 093): the Proposal form's SDGs, and the In-House
  // Review form's URDEA agenda (the SDGs plus Waray Culture and the Arts).
  const proposalAgendas = useMemo(
    () => agendasFromOptions(optionLists, SDG_AGENDAS.filter(a => a.agenda !== 'Waray Culture and the Arts')),
    [optionLists]
  );
  const urdeaAgendas = useMemo(() => agendasFromOptions(completePaperOptionLists, SDG_AGENDAS), [completePaperOptionLists]);
  const [classification, setClassification] = useState(EMPTY_CLASSIFICATION);
  const setClassificationField = (field, ids) => setClassification(c => ({ ...c, [field]: ids }));
  const [presenters, setPresenters] = useState([]);
  const [ownProfile, setOwnProfile] = useState(null);
  const [ongoingStudy, setOngoingStudy] = useState('');
  const [publishedStudy, setPublishedStudy] = useState('');
  const [typeOfResearch, setTypeOfResearch] = useState('');
  const [socioeconomicObjective, setSocioeconomicObjective] = useState('');
  const [urdeaAgenda, setUrdeaAgenda] = useState('');
  // One entry per URDEA agenda that has been answered, keyed by the agenda's
  // submit-field prefix: { sdg_no_poverty: { target, indicator }, ... }.
  const [sdgSelection, setSdgSelection] = useState({});
  const setSdgChoice = (field, choice) => setSdgSelection(s => ({ ...s, [field]: choice }));
  // Shared by the R&D Proposal form's Sustainable Development Goal section and
  // the In-House Review form's URDEA section — same agenda state, same
  // hide/show behaviour. Switching agenda drops whatever target/indicator was
  // picked under the previous one, which is no longer being asked for.
  const handleUrdeaAgendaChange = (v) => {
    setUrdeaAgenda(v);
    setSdgSelection(s => selectSdgAgenda(s, v, isProposal ? proposalAgendas : urdeaAgendas));
  };
  const [cluster, setCluster] = useState('');

  const EMPTY_FUNDING_ENTRY = { amount: '' };

  // Multiple presenters and co-authors — joined into the existing single
  // presenter_name/proponents fields on submit, so no backend change is
  // needed to support more than one of either. Qualification, Source of
  // Funding etc. ride along with each presenter entry — adding a presenter
  // grows another block of these questions, same as the paper form does.
  // fundingEntries is its own add/remove list within each presenter (a
  // presenter can draw funding from more than one source).
  const [presenterEntries, setPresenterEntries] = useState([{
    name: '', qualification: '', specialization: '', age: '', sex: '', timeSpent: '',
    sourceOfFunding: '', fundingEntries: [{ ...EMPTY_FUNDING_ENTRY }],
  }]);
  const [coAuthorEntries, setCoAuthorEntries] = useState([{ name: '', qualification: '', specialization: '', age: '', sex: '', timeSpent: '' }]);

  const updPresenterName = (i, val) => {
    setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, name: val } : e));
    // Presenter #1 is the presenter the Campus/College questions are about.
    if (i === 0) applyPresenterProfile(val);
  };
  const updPresenterQualification = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, qualification: val } : e));
  const updPresenterSpecialization = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, specialization: val } : e));
  const updPresenterSourceOfFunding = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, sourceOfFunding: val } : e));
  const updPresenterFundingAmount = (i, fi, val) => setPresenterEntries(list => list.map((e, idx) =>
    idx === i ? { ...e, fundingEntries: e.fundingEntries.map((fe, fidx) => fidx === fi ? { ...fe, amount: val } : fe) } : e
  ));
  const addPresenterFundingEntry = (i) => setPresenterEntries(list => list.map((e, idx) =>
    idx === i ? { ...e, fundingEntries: [...e.fundingEntries, { ...EMPTY_FUNDING_ENTRY }] } : e
  ));
  const removePresenterFundingEntry = (i, fi) => setPresenterEntries(list => list.map((e, idx) =>
    idx === i ? { ...e, fundingEntries: e.fundingEntries.filter((_, fidx) => fidx !== fi) } : e
  ));
  const updPresenterAge = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, age: val } : e));
  const updPresenterSex = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, sex: val } : e));
  const updPresenterTimeSpent = (i, val) => setPresenterEntries(list => list.map((e, idx) => idx === i ? { ...e, timeSpent: val } : e));
  const addPresenterEntry = () => setPresenterEntries(list => [...list, {
    name: '', qualification: '', specialization: '', age: '', sex: '', timeSpent: '',
    sourceOfFunding: '', fundingEntries: [{ ...EMPTY_FUNDING_ENTRY }],
  }]);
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
    proposalsApi.presenters()
      // Each roster name carries the campus and college its own profile says
      // it belongs to; `own` is the same lookup for whoever is filling in
      // the form.
      .then(r => { setPresenters(r.data.presenters || []); setOwnProfile(r.data.own || null); })
      .catch(() => { });
  }, []);

  /**
   * Campus and College of Presenter are answered from the presenter's own
   * profile rather than picked by hand — the same person was otherwise filed
   * under two different campuses across two submissions.
   *
   * Both stay editable: a presenter really can present from somewhere else,
   * and a college with no counterpart in the schools list resolves to nothing,
   * which leaves the picker for the author.
   */
  const applyPresenterProfile = (name) => {
    const profile = presenters.find(x => x.name === name);
    setF(f => ({
      ...f,
      presenter_campus: profile?.campus || '',
      presenter_college: profile?.college || '',
    }));
  };

  // Before a presenter has been named — and on the In-House Review form,
  // which names its presenters in its own list — the author's own profile
  // answers both questions.
  useEffect(() => {
    if (!ownProfile) return;
    setF(f => (f.presenter_campus || f.presenter_college
      ? f
      : { ...f, presenter_campus: ownProfile.campus || '', presenter_college: ownProfile.college || '' }));
  }, [ownProfile]);

  const isProposal = form.submission_type === 'proposal';
  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  // Fetch admin-editable form instructions from the DB.
  const { data: siteData } = useFetch('/site-settings');
  const instructionsProposal = siteData?.data?.form_instructions_proposal?.length
    ? siteData.data.form_instructions_proposal
    : DEFAULT_INSTRUCTIONS_PROPOSAL;
  const instructionsCompletePaper = siteData?.data?.form_instructions_complete_paper?.length
    ? siteData.data.form_instructions_complete_paper
    : DEFAULT_INSTRUCTIONS_COMPLETE_PAPER;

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

  // The rank quota for this cycle year. A member whose rank requirement for
  // this track is already met will have the hand-in refused by the server, so
  // the form says so up front — and still lets the entry be saved as a draft
  // for the next cycle rather than throwing the work away.
  // Fails open: a quota that could not be read leaves the form usable, because
  // the server enforces the same rule again on submit.
  const { data: quota } = useFetch(
    activeWindow ? '/research-requirements/quota/me' : '',
    { cycle_year: activeWindow?.cycle_year }
  );
  const quotaTrack   = activeWindow ? quota?.[activeWindow.submission_type] : null;
  const quotaBlocked = !!quotaTrack?.blocked;
  const quotaNotice  = quotaBlocked
    ? `You have already met the ${quota.academic_rank} requirement of ${quotaTrack.min} ` +
      `${activeWindow.submission_type === 'complete_paper' ? 'complete paper' : 'research proposal'}` +
      `${quotaTrack.min === 1 ? '' : 's'} for ${quota.cycle_year}.`
    : '';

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

  const handleSubmit = async (e, action = 'draft') => {
    e.preventDefault();
    // Block submitting (not draft saving) when duplicates are found and not dismissed
    if (action === 'submit' && dupBlocksSubmit) {
      setError('Please review the potential duplicate submissions above before submitting.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // Saving a draft stays open — only handing it in is capped.
    if (action === 'submit' && quotaBlocked) {
      setError(`${quotaNotice} Save this as a draft and submit it in the next cycle year instead.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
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

      // Cluster, Priority Agenda and Socioeconomic Objective — each a
      // one-or-zero-element set of form_options ids. Sent on the Proposal
      // track only, since ClassificationSections is the only thing that
      // fills them; empty lists included, so clearing a section on a
      // redraft actually clears it server-side. The In-House Review track
      // asks the same questions as plain radio groups below, and sending its
      // three always-empty lists here would make the server null out the
      // very columns those answers are stored in.
      if (isProposal) {
        Object.entries(classification).forEach(([field, ids]) => fd.append(field, JSON.stringify(ids)));
      }
      if (ongoingStudy) fd.append('is_ongoing_study', ongoingStudy);
      if (publishedStudy) fd.append('is_published_study', publishedStudy);
      if (typeOfResearch) fd.append('type_of_research', typeOfResearch);
      if (socioeconomicObjective) fd.append('socioeconomic_objective', socioeconomicObjective);
      if (urdeaAgenda) fd.append('urdea_agenda', urdeaAgenda);
      // Target and indicator for the chosen agenda only. The indicator is
      // sent only when it belongs to a target of that agenda, so a stale
      // answer can never ride along under a different agenda's field.
      const agendaEntry = (isProposal ? proposalAgendas : urdeaAgendas).find(a => a.agenda === urdeaAgenda);
      if (agendaEntry) {
        const { target = '', indicator = '' } = sdgSelection[agendaEntry.field] || {};
        if (target) fd.append('urdea_target', target);
        if (indicator && agendaEntry.targets.some(t => t.value === target)) {
          fd.append('urdea_indicator', indicator);
        }
      }
      if (cluster) fd.append('cluster', cluster);
      files.forEach(f => fd.append('documents', f));
      if (isProposal && endorsementFile) fd.append('endorsement', endorsementFile);

      const res = await proposalsApi.create(fd);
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

  // The lookup failed, so we don't know what is open. Saying "no call is open"
  // here would blame the RMEC for a broken request and leave the user waiting
  // for a window that is already running — report the failure and offer a retry.
  if (openCalls.error) {
    return (
      <div className="content animate-in">
        <div className="card empty-state">
          <i className="fas fa-triangle-exclamation empty-state__icon empty-state__icon--warning" />
          <h3 className="empty-state__title">Couldn't check the open calls</h3>
          <p className="empty-state__description">
            {openCalls.error} The submission form stays closed until we can confirm
            which call you'd be filing against.
          </p>
          <button
            type="button"
            className="btn btn--primary"
            style={{ marginTop: 'var(--space-5)' }}
            onClick={openCalls.refetch}
          >
            <i className="fas fa-rotate-right" /> Try again
          </button>
        </div>
      </div>
    );
  }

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

      {/* Instructions card — content is fetched from DB so admin can edit it
           in Settings → Form Instructions without touching source code. */}
      <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)', borderLeft: '3px solid var(--color-primary)' }}>
        <h3 className="card__title" style={{ marginBottom: 'var(--space-3)' }}>
          <i className="fas fa-circle-info" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
          Instructions
        </h3>
        <ol style={{ margin: 0, paddingLeft: 'var(--space-5)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.9 }}>
          {(isProposal ? instructionsProposal : instructionsCompletePaper).map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ol>
      </div>

      {quotaBlocked && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-4)' }}>
          <strong>Yearly research requirement already met.</strong>
          <p style={{ margin: 'var(--space-2) 0 0' }}>
            {quotaNotice} No further entries can be submitted this cycle year unless the
            RMEO raises the requirement for your rank. You can still fill this in and
            <strong> Save as Draft</strong> — the draft can be submitted once the next
            cycle year opens.
          </p>
        </div>
      )}

      {missing.length > 0 && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-4)' }} ref={missingRef} role="alert">
          <strong>Not ready to submit yet:</strong>
          <ul style={{ margin: 'var(--space-2) 0 0', paddingLeft: 'var(--space-5)' }}>
            {missing.map(m => <li key={m}>{MISSING_LABELS[m] || m}</li>)}
          </ul>
        </div>
      )}

      <form onSubmit={e => handleSubmit(e, 'submit')} onChangeCapture={() => setDirty(true)}>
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
              <input
                className="form-input"
                style={{
                  ...inputStyle,
                  ...(dupBlocksSubmit
                    ? { borderColor: '#f59e0b', boxShadow: '0 0 0 3px rgba(245,158,11,0.15)' }
                    : {}),
                }}
                value={form.title}
                onChange={upd('title')}
                required
                placeholder="Enter the full title of your research"
              />
              <DuplicateWarning
                duplicates={dupMatches}
                checking={dupChecking}
                dismissed={dupDismissed}
                onDismiss={() => setDupDismissed(true)}
              />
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
                On-going?/Published? are stored as is_ongoing_study /
                is_published_study (migration 036). */}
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
                        <input type="radio" name="ongoingStudy" checked={ongoingStudy === v} onChange={() => setOngoingStudy(v)}
                               onClick={() => { if (ongoingStudy === v) setOngoingStudy(''); }} />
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
                        <input type="radio" name="publishedStudy" checked={publishedStudy === v} onChange={() => setPublishedStudy(v)}
                               onClick={() => { if (publishedStudy === v) setPublishedStudy(''); }} />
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
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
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

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {QUALIFICATION_OPTIONS.map(q => (
                        <label key={q} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`presenterQualification-${i}`} checked={entry.qualification === q} onChange={() => updPresenterQualification(i, q)}
                                 onClick={() => { if (entry.qualification === q) updPresenterQualification(i, ''); }} />
                          {q}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Area of Specialization/Discipline — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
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

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {SPECIALIZATION_OPTIONS.map(s => (
                        <label key={s} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`presenterSpecialization-${i}`} checked={entry.specialization === s} onChange={() => updPresenterSpecialization(i, s)}
                                 onClick={() => { if (entry.specialization === s) updPresenterSpecialization(i, ''); }} />
                          {s}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Age — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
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

                    <input type="number" className="form-input" style={inputStyle} value={entry.age} onChange={e => updPresenterAge(i, e.target.value)} min={0} />
                  </div>
                ))}
              </div>

              {/* Sex — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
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

                    <input className="form-input" style={inputStyle} value={entry.sex} onChange={e => updPresenterSex(i, e.target.value)} />
                  </div>
                ))}
              </div>

              {/* Estimated Percentage (%) of Time Spent in R&D — same auto-growing card pattern */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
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

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                      {TIME_SPENT_OPTIONS.map(t => (
                        <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                          <input type="radio" name={`presenterTimeSpent-${i}`} checked={entry.timeSpent === t} onChange={() => updPresenterTimeSpent(i, t)}
                                 onClick={() => { if (entry.timeSpent === t) updPresenterTimeSpent(i, ''); }} />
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
                          <input type="radio" name={`coAuthorQualification-${i}`} checked={entry.qualification === q} onChange={() => updCoAuthorQualification(i, q)}
                                 onClick={() => { if (entry.qualification === q) updCoAuthorQualification(i, ''); }} />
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
                          <input type="radio" name={`coAuthorSpecialization-${i}`} checked={entry.specialization === s} onChange={() => updCoAuthorSpecialization(i, s)}
                                 onClick={() => { if (entry.specialization === s) updCoAuthorSpecialization(i, ''); }} />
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
                          <input type="radio" name={`coAuthorTimeSpent-${i}`} checked={entry.timeSpent === t} onChange={() => updCoAuthorTimeSpent(i, t)}
                                 onClick={() => { if (entry.timeSpent === t) updCoAuthorTimeSpent(i, ''); }} />
                          {t}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Source of Funding — DOST Survey. One radio group plus one PHP
                    amount per possible source, repeated per Presenter (same
                    auto-growing pattern as Qualification/Age/Sex above:
                    "Add Presenter" adds another Source of Funding block). */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                <div>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>Source of Funding</h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    *Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)
                  </p>
                </div>
                {presenterEntries.map((entry, i) => (
                  <div key={i} style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                    <div>
                      <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
                        Source of Funding {i === 0 && <span style={{ color: 'var(--color-danger)' }}>*</span>}
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                        {FUNDING_SOURCE_OPTIONS.map(({ value, label }) => (
                          <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                            <input type="radio" name={`presenterSourceOfFunding-${i}`} checked={entry.sourceOfFunding === value} onChange={() => updPresenterSourceOfFunding(i, value)}
                                   onClick={() => { if (entry.sourceOfFunding === value) updPresenterSourceOfFunding(i, ''); }} />
                            {label}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, marginBottom: 'var(--space-3)' }}>
                        Source of Funding, how much in PHP? Indicate '0' if none.
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                        {entry.fundingEntries.map((fe, fi) => (
                          <div key={fi} style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                            <input
                              className="form-input" style={inputStyle}
                              value={fe.amount} onChange={e => updPresenterFundingAmount(i, fi, e.target.value)} placeholder="Your answer"
                            />
                            {entry.fundingEntries.length > 1 && (
                              <button type="button" className="btn btn--ghost btn--icon btn--sm" style={{ color: 'var(--color-danger)' }} onClick={() => removePresenterFundingEntry(i, fi)} title="Remove">
                                <i className="fas fa-times" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                      <button type="button" className="btn btn--outline btn--sm" style={{ marginTop: 'var(--space-3)' }} onClick={() => addPresenterFundingEntry(i)}>
                        <i className="fas fa-plus" /> Add Source of Funding
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Type of Research — DOST Survey. */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ fontSize: 'var(--text-sm)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <h3 className="card__title">Type of Research</h3>
                  <p>*Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)</p>
                  <p>*Basic Research. Any systematic and creative work undertaken primarily to acquire new knowledge of the underlying foundations of phenomena and observable facts, without any particular or specific application or use in view. Analyses of properties, structures and relationships with a view formulating and testing hypotheses, theories or laws. The results of basic research are not generally sold but are usually published in scientific journals or circulated colleagues.</p>
                  <p>*Applied Research. Original investigation to acquire new knowledge with a specific application view. Activities that determine the possible uses for the findings of basic research. The results of applied research are intended primarily to be valid for possible application to products, operations, methods or systems. Applied Research develops ideas into operational forms. Information knowledge derived from applied research may be published in peer-reviewed journals or subjected to other forms of intellectual property protection.</p>
                  <p>*Experimental development. Systematic work, drawing on knowledge gained from research and practical experience and producing additional knowledge, which is directed to producing new product or processes or to improving existing products or processes.</p>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Type of Research <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {(completePaperOptionLists.type_of_research || []).map(({ id, label: v }) => (
                      <label key={id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                        <input type="radio" name="typeOfResearch" checked={typeOfResearch === v} onChange={() => setTypeOfResearch(v)}
                               onClick={() => { if (typeOfResearch === v) setTypeOfResearch(''); }} />
                        {v}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Socioeconomic Objectives — DOST Survey. */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ fontSize: 'var(--text-sm)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <h3 className="card__title">Socioeconomic Objectives</h3>
                  <p>*Required information needed by DOST Survey on R&amp;D Expenditure &amp; Human Resources (Public Higher Education Sector)</p>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Socioeconomic objective that your paper contributed to: <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {(completePaperOptionLists.socioeconomic_objective || []).map(({ id, label: v }) => (
                      <label key={id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                        <input type="radio" name="socioeconomicObjective" checked={socioeconomicObjective === v} onChange={() => setSocioeconomicObjective(v)}
                               onClick={() => { if (socioeconomicObjective === v) setSocioeconomicObjective(''); }} />
                        {v}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* College or External Campus */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ fontSize: 'var(--text-sm)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <h3 className="card__title">College or External Campus</h3>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Campus of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <select className="form-input" style={inputStyle} value={form.presenter_campus} onChange={upd('presenter_campus')}>
                    <option value="">Select campus…</option>
                    {campusNames.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
                    Filled in from the presenter's profile. Change it only if they are presenting from elsewhere.
                  </p>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    College of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <select className="form-input" style={inputStyle} value={form.presenter_college} onChange={upd('presenter_college')}>
                    <option value="">Select college…</option>
                    {schoolNames.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
                    Filled in from the presenter's profile. Change it only if they are presenting from elsewhere.
                  </p>
                </div>
              </div>

              {/* University Research and Development and Extension Agenda (URDEA) —
                    the agenda-picker card plus its cascading target/indicator
                    cards. Same SdgAgendaPicker/SdgAgendaSections pair the R&D
                    Proposal form reuses above for its Sustainable Development
                    Goal section, just with the full 18-agenda list. */}
              <SdgAgendaPicker
                title="University Research and Development and Extension Agenda (URDEA)"
                description="Indicate which Agenda your paper belongs to. Revised Agenda was approved last University Research and Development and Extension Council Meeting last March 29, 2022."
                questionLabel="University Research and Development and Extension Agenda (URDEA)"
                values={urdeaAgendas.map(a => a.agenda)}
                agenda={urdeaAgenda}
                onSelect={handleUrdeaAgendaChange}
              />
              <SdgAgendaSections
                agenda={urdeaAgenda}
                selection={sdgSelection}
                onChange={setSdgChoice}
                agendas={urdeaAgendas}
              />

              {/* Cluster */}
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ fontSize: 'var(--text-sm)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Cluster <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </h3>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Indicate which cluster your paper belongs to.</p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {(completePaperOptionLists.cluster || []).map(({ id, label: v }) => (
                    <label key={id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                      <input type="radio" name="cluster" checked={cluster === v} onChange={() => setCluster(v)}
                             onClick={() => { if (cluster === v) setCluster(''); }} />
                      {v}
                    </label>
                  ))}
                </div>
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
                <select
                  className="form-input"
                  style={inputStyle}
                  value={form.presenter_name}
                  onChange={e => { upd('presenter_name')(e); applyPresenterProfile(e.target.value); }}
                >
                  <option value="">Select presenter…</option>
                  {presenters.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Campus of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <select className="form-input" style={inputStyle} value={form.presenter_campus} onChange={upd('presenter_campus')}>
                  <option value="">Select campus…</option>
                  {campusNames.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
                  Filled in from the presenter's profile. Change it only if they are presenting from elsewhere.
                </p>
              </div>

              <div className="form-group">
                <label className="form-label">College of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <select className="form-input" style={inputStyle} value={form.presenter_college} onChange={upd('presenter_college')}>
                  <option value="">Select college…</option>
                  {schoolNames.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
                  Filled in from the presenter's profile. Change it only if they are presenting from elsewhere.
                </p>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Proponents <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                <textarea className="form-input form-textarea" rows={2} style={inputStyle} value={form.proponents} onChange={upd('proponents')} placeholder="List all proponents involved in this research" />
              </div>
            </div>
          )}

          {/* Sustainable Development Goal — the same agenda -> target ->
                indicator hide/show card pair the In-House Review form uses
                for its URDEA section (SdgAgendaPicker/SdgAgendaSections),
                reused here with the same agenda list minus "Waray Culture
                and the Arts", which doesn't apply to the Proposal track. */}
          {isProposal && (
            <>
              <SdgAgendaPicker
                title="Sustainable Development Goal"
                questionLabel="Sustainable Development Goal"
                values={proposalAgendas.map(a => a.agenda)}
                agenda={urdeaAgenda}
                onSelect={handleUrdeaAgendaChange}
              />
              <SdgAgendaSections
                agenda={urdeaAgenda}
                selection={sdgSelection}
                onChange={setSdgChoice}
                agendas={proposalAgendas}
              />
            </>
          )}

          {/* The remaining three classification sections — Cluster, Priority
                Agenda and Socioeconomic Objective. Proposals only; the
                In-House Review track asks the same questions as its own
                plain radio groups above. The options come from the
                admin-editable catalogue. */}
          {isProposal && (
            <ClassificationSections
              lists={optionLists}
              selection={classification}
              onChange={setClassificationField}
            />
          )}

          {/* Action buttons */}
          <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
            {/* The form only renders once it is bound to a running call, so
                  there is no closed-window case left to guard against here. */}
            <button type="button" className="btn btn--ghost btn--lg" onClick={() => leaveForm('/research')} style={{ flex: '1 1 160px', justifyContent: 'center' }}>
              <i className="fas fa-times" /> Cancel
            </button>
            <button type="button" className="btn btn--ghost btn--lg" disabled={saving} style={{ flex: '1 1 160px', justifyContent: 'center' }} onClick={e => handleSubmit(e, 'draft')}>
              <i className="fas fa-floppy-disk" /> Save as Draft
            </button>
            {/* Capped by the rank's yearly requirement — Save as Draft above
                  stays enabled so the work is never lost, only held. */}
            <button
              type="submit"
              className="btn btn--primary btn--lg"
              disabled={saving || quotaBlocked || dupBlocksSubmit}
              title={
                dupBlocksSubmit ? 'Review the potential duplicate warnings before submitting'
                : quotaBlocked ? quotaNotice
                : undefined
              }
              style={{ flex: '1 1 160px', justifyContent: 'center' }}
            >
              {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</>
                : dupBlocksSubmit ? <><i className="fas fa-triangle-exclamation" /> Duplicate Warning</>
                : quotaBlocked ? <><i className="fas fa-lock" /> Requirement Met</>
                : <><i className="fas fa-paper-plane" /> Submit Proposal</>}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
