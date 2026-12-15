import { useState, useEffect, useMemo, useRef } from 'react';
import { MISSING_LABELS } from '../../utils/missingFields.js';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { proposalsApi } from '../../api/proposalsApi';
import { useFetch } from '../../hooks/useFetch.js';
import { useOpenCalls } from '../../hooks/useOpenCalls.js';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx';
import MissingDetailsPanel from '../../components/proposals/MissingDetailsPanel.jsx';
import { formatDayRange } from '../../utils/callSchedule.js';
import { useToast } from '../../components/ui/Toast.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { formatDay, deadlineStatus, DEADLINE_TONE_COLOR } from '../../utils/callSchedule.js';
import { SUBMISSION_TYPES, QUARTERS, FUNDING_SOURCE_LABELS, cycleYearOptions } from '../../utils/constants.js';
import { useOrgUnits } from '../../hooks/useOrgUnits.js';
import { useFormOptions } from '../../hooks/useFormOptions.js';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning.js';
import ClassificationSections from '../../components/proposals/ClassificationSections.jsx';
import WaysForwardFields from '../../components/proposals/WaysForwardFields.jsx';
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


function describeDraftGaps({ proposal, missing_fields: missing = [], presenter_entries: presenters = [] }) {
  const firstPresenter = presenters[0];
  const grouped = {
    quarter: [
      !proposal.cycle_year && 'Select the cycle year.',
      !proposal.quarter && 'Select the quarter.',
    ],
    study_dates: [
      !proposal.start_date && 'Enter the start date of the study.',
      !proposal.end_date && 'Enter the completion date of the study.',
    ],
    study_status: [
      proposal.is_ongoing_study == null && 'Answer whether the study is on-going.',
      proposal.is_published_study == null && 'Answer whether the study is published.',
    ],
    presenter_details: [
      !firstPresenter?.qualification && 'Presenter #1: Highest qualification',
      !firstPresenter?.specialization && 'Presenter #1: Area of specialization',
      firstPresenter?.age == null && 'Presenter #1: Age',
      !firstPresenter?.sex?.trim() && 'Presenter #1: Sex',
      firstPresenter?.time_spent_percent == null && 'Presenter #1: Time spent in R&D',
      !firstPresenter?.source_of_funding && 'Presenter #1: Source of funding',
    ],
  };

  return missing.flatMap(field => {
    const details = grouped[field]?.filter(Boolean);
    return details?.length ? details : [MISSING_LABELS[field] || field];
  });
}

const currentYear = new Date().getFullYear();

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

function savedPathways(value) {
  if (Array.isArray(value)) return value;
  try { return JSON.parse(value || '[]'); } catch { return []; }
}

function savedSurveyEntry(row) {
  return {
    ...row,
    qualification: row.qualification || '', specialization: row.specialization || '',
    age: row.age ?? '', sex: row.sex || '',
    timeSpent: row.time_spent_percent == null ? '' : `${row.time_spent_percent}%`,
    sourceOfFunding: row.source_of_funding || '',
    fundingEntries: [{ amount: row[`funding_amount_${row.source_of_funding}`] ?? '' }],
  };
}

const savedYesNo = (value) => value == null ? '' : Number(value) ? 'Yes' : 'No';

/**
 * One line of the Review your draft summary: a green check once the answer is
 * filled in, an orange mark while it is still empty.
 */
function SummaryItem({ label, value, empty }) {
  const filled = Boolean(value);
  return (
    <>
      <dt style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontWeight: 600, marginTop: 'var(--space-3)' }}>
        <i className={`fas ${filled ? 'fa-circle-check' : 'fa-circle-exclamation'}`}
           style={{ color: filled ? 'var(--color-success)' : 'var(--color-warning)' }}
           role="img" aria-label={filled ? 'Filled in' : 'Not filled in yet'} />
        {label}
      </dt>
      <dd style={{ margin: '0 0 0 calc(1em + var(--space-2))', color: filled ? 'var(--text-primary)' : 'var(--text-muted)' }}>
        {filled ? value : empty}
      </dd>
    </>
  );
}

export default function ProposalCreate({ draftType, draftData, canTagCoAuthors = true } = {}) {
  const draftOnly = Boolean(draftType);
  const draft = draftData?.proposal;
  const savedFiles = (draftData?.documents || []).filter(doc => doc.doc_type === draft?.submission_type);
  const savedEndorsement = draftData?.documents?.find(doc => doc.doc_type === 'endorsement');
  const savedCoAuthors = draftData?.authors?.filter(author => author.author_role === 'co') || [];
  const backToDetails = draft ? `/research/${draft.id}` : '/research';
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames, schoolNames } = useOrgUnits();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  // Pre-fill from the "Call for Proposals" page (?type=&cycle_year=&quarter=),
  // if present and valid — never trust these blindly since they're user-editable.
  const prefillType = Object.keys(SUBMISSION_TYPES).includes(searchParams.get('type')) ? searchParams.get('type') : 'proposal';
  const prefillYear = cycleYearOptions().includes(Number(searchParams.get('cycle_year'))) ? searchParams.get('cycle_year') : String(currentYear);
  const prefillQuarter = ['1', '2', '3', '4'].includes(searchParams.get('quarter')) ? searchParams.get('quarter') : '';

  const [form, setF] = useState({
    title: draft?.title || '',
    budget: draft?.budget ?? '', funding_source: draft?.funding_source || '',
    start_date: draft?.start_date?.slice(0, 10) || '', end_date: draft?.end_date?.slice(0, 10) || '',
    submission_type: draftType || prefillType,
    cycle_year: draft?.cycle_year || (draftOnly ? '' : prefillYear),
    quarter: draft?.quarter || (draftOnly ? '' : prefillQuarter),
    presenter_name: draft?.presenter_name || '', presenter_campus: draft?.presenter_campus || '',
    presenter_college: draft?.presenter_college || '',
    proponents: draft?.proponents || savedCoAuthors.filter(author => !author.instructor_id).map(author => author.name).join('\n'),
    ...(draft ? { venue: draft.venue || '', host: draft.host || '' } : {}),
  });
  const [files, setFiles] = useState([]);
  const [step, setStep] = useState(0);
  const stepHeading = useRef(null);
  const goToStep = (next) => {
    setStep(next);
    requestAnimationFrame(() => stepHeading.current?.focus());
  };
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
  const { duplicates: dupMatches, checking: dupChecking } = useDuplicateCheck(form.title, draft?.id);
  const [dupDismissed, setDupDismissed] = useState(false);
  // Reset dismissal whenever the user changes the title
  useEffect(() => { setDupDismissed(false); }, [form.title]);
  // Only block the final "Submit" action — not the draft save
  const dupBlocksSubmit = dupMatches.length > 0 && !dupDismissed;

  // Set by any edit inside the form; guards reloads and Cancel against lost work.
  const [dirty, setDirty] = useState(false);
  const allowNavigation = useUnsavedChangesWarning(dirty);

  const leaveForm = async (to) => {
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
  const initialClassification = useMemo(() => Object.fromEntries(
    Object.keys(EMPTY_CLASSIFICATION).map(field => [field, (draftData?.form_options || [])
      .filter(option => option.list_key === field.slice(0, -4)).map(option => option.id)]),
  ), [draftData]);
  const [classification, setClassification] = useState(initialClassification);
  const setClassificationField = (field, ids) => setClassification(c => ({ ...c, [field]: ids }));
  const [presenters, setPresenters] = useState([]);
  const [ownProfile, setOwnProfile] = useState(null);
  const { data: facultyData } = useFetch('/faculty', { per_page: 100 });
  const facultyOptions = useMemo(
    () => (facultyData?.data || []).filter(f => f.is_active).sort((a, b) =>
      `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`)
    ),
    [facultyData]
  );
  const [ongoingStudy, setOngoingStudy] = useState(savedYesNo(draft?.is_ongoing_study));
  const [publishedStudy, setPublishedStudy] = useState(savedYesNo(draft?.is_published_study));
  const [fundingEligibilityDeclared, setFundingEligibilityDeclared] = useState(Boolean(Number(draft?.funding_eligible)));
  const [futurePlanPathways, setFuturePlanPathways] = useState(() => savedPathways(draft?.future_plan_pathways));
  const [futurePlans, setFuturePlans] = useState(draft?.future_plans || '');
  const [typeOfResearch, setTypeOfResearch] = useState(draft?.type_of_research || '');
  const [socioeconomicObjective, setSocioeconomicObjective] = useState(draft?.socioeconomic_objective || '');
  const [urdeaAgenda, setUrdeaAgenda] = useState(draft?.urdea_agenda || '');
  // One entry per URDEA agenda that has been answered, keyed by the agenda's
  // submit-field prefix: { sdg_no_poverty: { target, indicator }, ... }.
  const [sdgSelection, setSdgSelection] = useState(() => draft?.urdea_agenda ? {
    [draft.urdea_agenda]: { target: draft.urdea_target || '', indicator: draft.urdea_indicator || '' },
  } : {});
  const setSdgChoice = (field, choice) => setSdgSelection(s => ({ ...s, [field]: choice }));
  // Shared by the R&D Proposal form's Sustainable Development Goal section and
  // the In-House Review form's URDEA section — same agenda state, same
  // hide/show behaviour. Switching agenda drops whatever target/indicator was
  // picked under the previous one, which is no longer being asked for.
  const handleUrdeaAgendaChange = (v) => {
    setUrdeaAgenda(v);
    setSdgSelection(s => selectSdgAgenda(s, v, isProposal ? proposalAgendas : urdeaAgendas));
  };
  const [cluster, setCluster] = useState(draft?.research_cluster || '');

  const EMPTY_FUNDING_ENTRY = { amount: '' };

  // Multiple presenters and co-authors — joined into the existing single
  // presenter_name/proponents fields on submit, so no backend change is
  // needed to support more than one of either. Qualification, Source of
  // Funding etc. ride along with each presenter entry — adding a presenter
  // grows another block of these questions, same as the paper form does.
  // fundingEntries is its own add/remove list within each presenter (a
  // presenter can draw funding from more than one source).
  const [presenterEntries, setPresenterEntries] = useState(() => {
    if (draftData?.presenter_entries?.length) return draftData.presenter_entries.map(savedSurveyEntry);
    const names = draft?.presenter_name?.split(';').map(name => name.trim()).filter(Boolean);
    return (names?.length ? names : ['']).map(name => savedSurveyEntry({ name }));
  });
  const [proposalCoAuthors, setProposalCoAuthors] = useState(() => savedCoAuthors.filter(author => author.instructor_id));
  const [coAuthorEntries, setCoAuthorEntries] = useState(() => {
    const rows = draftData?.co_author_entries || [];
    const unmatchedAuthors = savedCoAuthors.filter(author => !rows.some(row => author.instructor_id
      ? Number(row.instructor_id) === Number(author.instructor_id)
      : row.name === author.name));
    const entries = [...rows, ...unmatchedAuthors];
    return entries.length ? entries.map(savedSurveyEntry) : [{
    name: '', instructor_id: null, email: null,
    qualification: '', specialization: '', age: '', sex: '', timeSpent: '',
    }];
  });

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

  const updCoAuthor = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i
    ? { ...e, name: val, instructor_id: null, email: null }
    : e));
  const updCoAuthorQualification = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, qualification: val } : e));
  const updCoAuthorSpecialization = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, specialization: val } : e));
  const updCoAuthorAge = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, age: val } : e));
  const updCoAuthorSex = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, sex: val } : e));
  const updCoAuthorTimeSpent = (i, val) => setCoAuthorEntries(list => list.map((e, idx) => idx === i ? { ...e, timeSpent: val } : e));
  const addCoAuthorEntry = () => setCoAuthorEntries(list => [...list, {
    name: '', instructor_id: null, email: null,
    qualification: '', specialization: '', age: '', sex: '', timeSpent: '',
  }]);
  const removeCoAuthorEntry = (i) => setCoAuthorEntries(list => list.filter((_, idx) => idx !== i));

  const addProposalCoAuthor = () => setProposalCoAuthors(list => [
    ...list, { name: '', instructor_id: null, email: null },
  ]);
  const removeProposalCoAuthor = (i) => setProposalCoAuthors(list => list.filter((_, idx) => idx !== i));

  const selectFacultyCoAuthor = (setEntries, index, rawId) => {
    const instructorId = Number(rawId) || null;
    const faculty = facultyOptions.find(f => Number(f.id) === instructorId);
    setEntries(list => list.map((entry, idx) => idx === index
      ? {
          ...entry,
          instructor_id: faculty?.id || null,
          name: faculty ? `${faculty.first_name} ${faculty.last_name}` : '',
          email: faculty?.email || null,
        }
      : entry));
  };

  const facultyAlreadySelected = (entries, currentIndex, facultyId) => entries.some(
    (entry, index) => index !== currentIndex && Number(entry.instructor_id) === Number(facultyId)
  );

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

  // The author presents unless someone else is picked: an empty Presenter field
  // (Name of Presenter, or In-House Review Presenter #1) starts with their name.
  // A presenter already chosen, or saved in a draft, is never replaced.
  useEffect(() => {
    const own = ownProfile?.presenter_name;
    if (!own) return;
    setF(f => (f.presenter_name ? f : { ...f, presenter_name: own }));
    setPresenterEntries(list => (list[0]?.name?.trim() ? list
      : [{ ...list[0], name: own }, ...list.slice(1)]));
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
  const { data: callData } = useFetch(draftOnly ? null : '/call-schedules', { cycle_year: form.cycle_year });
  const callsForType = (callData?.data || []).filter(c => c.submission_type === form.submission_type);
  const callToday = callData?.meta?.today;
  const selectedCall = callsForType.find(c => String(c.quarter) === String(form.quarter)) || null;
  const selectedCallStatus = deadlineStatus(selectedCall?.deadline_date, callToday);

  // Which windows are accepting entries. An entry belongs to exactly one
  // published call, and that call decides the type, year and quarter — so the
  // window is chosen once, on the Call page, and is not editable here.
  const openCalls = useOpenCalls(!draftOnly);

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
  const activeWindow = draftOnly ? null : boundWindow || soleWindow;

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
    if (saving || (action === 'submit' && !activeWindow)) return;
    if (!form.title.trim()) {
      setError('Enter a research title before saving or submitting.');
      goToStep(0);
      return;
    }
    if (action === 'submit') {
      const formElement = e.currentTarget.form || e.currentTarget;
      const invalid = formElement.querySelector(':invalid');
      if (invalid) {
        goToStep(Number(invalid.closest('[data-submission-step]')?.dataset.submissionStep || 0));
        requestAnimationFrame(() => invalid.reportValidity());
        return;
      }
    }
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
      // The server adds the submitting faculty member as lead author. Every
      // selected EVSU co-author carries an instructor_id, linking this shared
      // proposal to that faculty account and granting author permissions.
      const coAuthors = (isProposal ? proposalCoAuthors : coAuthorEntries)
        .filter(entry => entry.name?.trim())
        .map(entry => ({
          instructor_id: entry.instructor_id || null,
          name: entry.name.trim(),
          email: entry.email || null,
          author_role: 'co',
          affiliation: entry.affiliation || null,
        }));
      if (canTagCoAuthors) fd.append('authors', JSON.stringify(coAuthors));

      // Cluster, Priority Agenda and Socioeconomic Objective — each a
      // one-or-zero-element set of form_options ids. Sent on the Proposal
      // track only, since ClassificationSections is the only thing that
      // fills them; empty lists included, so clearing a section on a
      // redraft actually clears it server-side. The In-House Review track
      // asks the same questions as plain radio groups below, and sending its
      // three always-empty lists here would make the server null out the
      // very columns those answers are stored in.
      if (isProposal) {
        for (const [field, ids] of Object.entries(classification)) {
          if (!draft || ids !== initialClassification[field]) fd.append(field, JSON.stringify(ids));
        }
      }
      if (ongoingStudy || (draft && !isProposal)) fd.append('is_ongoing_study', ongoingStudy);
      if (publishedStudy || (draft && !isProposal)) fd.append('is_published_study', publishedStudy);
      if (!isProposal) fd.append('funding_eligible', fundingEligibilityDeclared ? '1' : '0');
      fd.append('future_plan_pathways', JSON.stringify(futurePlanPathways));
      fd.append('future_plans', futurePlans);
      if (typeOfResearch || (draft && !isProposal)) fd.append('type_of_research', typeOfResearch);
      if (socioeconomicObjective || (draft && !isProposal)) fd.append('socioeconomic_objective', socioeconomicObjective);
      if (urdeaAgenda || draft) fd.append('urdea_agenda', urdeaAgenda);
      // Target and indicator for the chosen agenda only. The indicator is
      // sent only when it belongs to a target of that agenda, so a stale
      // answer can never ride along under a different agenda's field.
      const agendaEntry = (isProposal ? proposalAgendas : urdeaAgendas).find(a => a.agenda === urdeaAgenda);
      const { target = '', indicator = '' } = sdgSelection[urdeaAgenda] || {};
      const agendaChanged = !draft || urdeaAgenda !== (draft.urdea_agenda || '') ||
        target !== (draft.urdea_target || '') || indicator !== (draft.urdea_indicator || '');
      if (agendaChanged) {
        if (draft || target) fd.set('urdea_target', target);
        const validIndicator = indicator && agendaEntry?.targets.some(t => t.value === target);
        if (draft || validIndicator) fd.set('urdea_indicator', validIndicator ? indicator : '');
      }
      if (!isProposal && (cluster || draft)) fd.append('cluster', cluster);
      files.forEach(f => fd.append('documents', f));
      if (isProposal && endorsementFile) fd.append('endorsement', endorsementFile);

      const res = await (draft ? proposalsApi.updateDraftForm(draft.id, fd) : proposalsApi.create(fd));
      const newId = res.data.id;

      toast.success(action === 'submit'
        ? (isProposal ? 'Proposal submitted for the Research Hearing.' : 'Complete paper submitted for the In-House Review.')
        : (draft ? 'Changes saved.' : 'Draft saved.'));
      allowNavigation();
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

  if (!draftOnly && openCalls.loading) return <LoadingSpinner />;

  // The lookup failed, so we don't know what is open. Saying "no call is open"
  // here would blame the RMEC for a broken request and leave the user waiting
  // for a window that is already running — report the failure and offer a retry.
  if (!draftOnly && openCalls.error) {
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
  if (!draftOnly && !openCalls.hasOpenCall) {
    return (
      <div className="content animate-in">
        <div className="card empty-state">
          <i className="fas fa-lock empty-state__icon" />
          <h3 className="empty-state__title">No call is open right now</h3>
          <p className="empty-state__description">
            Submissions are accepted only while the RMEC has a call running. Watch the
            {form.submission_type === 'complete_paper' ? ' Call for Papers' : ' Call for Proposals'} page — the form opens here as soon as the next window is published.
          </p>
          <Link to={`/research/call/${form.submission_type === 'complete_paper' ? 'papers' : 'proposals'}`} className="btn btn--primary" style={{ marginTop: 'var(--space-5)' }}>
            <i className="fas fa-bullhorn" /> View {form.submission_type === 'complete_paper' ? 'Call for Papers' : 'Call for Proposals'}
          </Link>
        </div>
      </div>
    );
  }

  // Calls are running, but the link didn't say which one this entry is for and
  // more than one is open. The window sets the type, year and quarter of the
  // whole entry, so it has to be picked before the form means anything.
  if (!draftOnly && !activeWindow) {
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

  const stepLabels = ['Research and files', draftOnly ? 'Research details' : 'Required details', draftOnly ? 'Review draft' : 'Review and submit'];
  // The gaps list follows the form as it is filled in, not just the last save:
  // each check re-reads the current answers, so an item drops off the moment it
  // is answered. Files count once picked. The server re-checks on Submit.
  const firstPresenter = presenterEntries[0] || {};
  const liveProposal = {
    ...draft,
    cycle_year: form.cycle_year, quarter: form.quarter,
    start_date: form.start_date, end_date: form.end_date,
    is_ongoing_study: ongoingStudy === '' ? null : ongoingStudy,
    is_published_study: publishedStudy === '' ? null : publishedStudy,
  };
  const livePresenter = {
    qualification: firstPresenter.qualification, specialization: firstPresenter.specialization,
    age: firstPresenter.age === '' ? null : firstPresenter.age, sex: firstPresenter.sex,
    time_spent_percent: firstPresenter.timeSpent === '' ? null : firstPresenter.timeSpent,
    source_of_funding: firstPresenter.sourceOfFunding,
  };
  const stillMissing = {
    quarter: !(form.cycle_year && form.quarter),
    title: !form.title.trim(),
    // A proposal picks its presenter from a dropdown (form.presenter_name);
    // the In-House Review keeps a list of presenters (presenterEntries).
    presenter_name: !(isProposal ? form.presenter_name : firstPresenter.name)?.trim(),
    presenter_campus: !form.presenter_campus?.trim(),
    presenter_college: !form.presenter_college?.trim(),
    ...(files.length ? { documents: false } : {}),
    ...(endorsementFile ? { endorsement: false } : {}),
    ...(isProposal ? {} : {
      study_dates: !(form.start_date && form.end_date),
      study_status: ongoingStudy === '' || publishedStudy === '',
      type_of_research: !typeOfResearch,
      socioeconomic_objective: !socioeconomicObjective,
      urdea_agenda: !urdeaAgenda,
      cluster: !cluster,
      presenter_details: !(livePresenter.qualification && livePresenter.specialization && livePresenter.age != null
        && livePresenter.sex?.trim() && livePresenter.time_spent_percent != null && livePresenter.source_of_funding),
    }),
  };
  const savedMissing = draftData?.missing_fields || [];
  const liveMissing = [...new Set([...savedMissing, ...Object.keys(stillMissing)])]
    .filter(field => stillMissing[field] ?? savedMissing.includes(field));
  const draftGaps = draftData
    ? describeDraftGaps({ ...draftData, proposal: liveProposal, presenter_entries: [livePresenter], missing_fields: liveMissing })
    : [];
  const draftHadGaps = savedMissing.length > 0;

  const hasNamedCoAuthor = coAuthorEntries.some(entry => entry.name?.trim());
  // The R&D Proposal form tags co-authors from the roster; the In-House Review
  // form keeps a list of co-author entries.
  const summaryCoAuthors = (isProposal ? proposalCoAuthors : coAuthorEntries)
    .map(entry => entry.name?.trim()).filter(Boolean);

  return (
    // Both submission forms (R&D Proposal and In-House Review) are capped at a
    // readable width and centred, instructions included.
    <div className="content animate-in" style={{ maxWidth: 880, width: '100%', marginInline: 'auto' }}>
      <div className="content__header">
        <div>
          <h1 className="content__title">{form.submission_type === 'complete_paper' ? 'EVSU In-House Review Submission' : 'EVSU R&D Proposal Submission'}</h1>
          <p className="content__subtitle">{draft ? 'Complete the submission using the details from your saved draft.' : draftOnly ? 'Add a title and save a draft at any time.' : 'Fill in the details below. All fields marked * are required.'}</p>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {draftHadGaps && draftGaps.length === 0 && (
        <div className="alert alert--success" role="status">
          <i className="fas fa-circle-check" /> All required details are filled in.{' '}
          {draftOnly ? 'Save your changes, then click Submit for Review on the research page.' : 'You can submit now.'}
        </div>
      )}

      <MissingDetailsPanel items={draftGaps} />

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

      <p role="status" className="text-muted">{dirty ? "Unsaved changes - save before leaving." : "No unsaved changes."}</p>
      <form noValidate onSubmit={e => {
        if (step === 2) {
          handleSubmit(e, draftOnly ? 'draft' : 'submit');
          return;
        }
        e.preventDefault();
        if (!saving) goToStep(step + 1);
      }} onChangeCapture={() => setDirty(true)}>
        <nav aria-label="Submission steps" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
          {stepLabels.map((label, index) => (
            <button key={label} type="button" disabled={saving} aria-current={step === index ? 'step' : undefined}
              className={step === index ? 'btn btn--primary' : 'btn btn--outline'} onClick={() => goToStep(index)}>
              {index + 1}. {label}
            </button>
          ))}
        </nav>
        <h2 ref={stepHeading} tabIndex={-1}>Step {step + 1} of 3: {stepLabels[step]}</h2>
        <p>You can save a draft at any step. Fields marked * are required for submission.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div hidden={step !== 0} data-submission-step="0" style={{ display: step === 0 ? 'flex' : 'none', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            {/* The call this entry is filed against. Chosen on the Call page
                  and fixed from here on: the window decides the submission
                  type, cycle year and quarter, and the server refuses an entry
                  filed against any other. The values ride along in `form`
                  state, which is what handleSubmit builds the FormData from. */}
            {activeWindow && <div style={{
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
            </div>}

            {draft && (
              <div className="grid-auto grid-auto--sm">
                <div className="form-group">
                  <label className="form-label" htmlFor="draft-cycle-year">Cycle Year</label>
                  <select id="draft-cycle-year" className="form-input" value={form.cycle_year} onChange={upd('cycle_year')}>
                    <option value="">Not set</option>
                    {cycleYearOptions(draft?.cycle_year).map(year => <option key={year} value={String(year)}>{year}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="draft-quarter">Quarter</label>
                  <select id="draft-quarter" className="form-input" value={form.quarter} onChange={upd('quarter')}>
                    <option value="">Select quarter</option>
                    {Object.entries(QUARTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="draft-venue">Venue</label>
                  <input id="draft-venue" className="form-input" maxLength={500} value={form.venue} onChange={upd('venue')} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="draft-host">Host</label>
                  <input id="draft-host" className="form-input" maxLength={500} value={form.host} onChange={upd('host')} />
                </div>
              </div>
            )}

            {/* A new draft saved without a call can still be given its cycle —
                an old paper in its own year, or one being prepared ahead of a
                call. Both may stay Not set; submitting needs an open call. */}
            {!draft && draftOnly && (
              <div className="grid-auto grid-auto--sm">
                <div className="form-group">
                  <label className="form-label" htmlFor="new-draft-cycle-year">Cycle Year</label>
                  <select id="new-draft-cycle-year" className="form-input" value={form.cycle_year} onChange={upd('cycle_year')}>
                    <option value="">Not set</option>
                    {cycleYearOptions().map(year => <option key={year} value={String(year)}>{year}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="new-draft-quarter">Quarter</label>
                  <select id="new-draft-quarter" className="form-input" value={form.quarter} onChange={upd('quarter')}>
                    <option value="">Not set</option>
                    {Object.entries(QUARTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
            )}

            {/* A new entry is filed against the call it was opened from, so its
                cycle is shown but fixed here: the server accepts it only for that
                call. Change call picks another cycle. */}
            {!draft && activeWindow && (
              <div className="grid-auto grid-auto--sm">
                <div className="form-group">
                  <label className="form-label" htmlFor="new-cycle-year">Cycle Year</label>
                  <select id="new-cycle-year" className="form-input" value={form.cycle_year} disabled aria-describedby="new-cycle-hint">
                    {cycleYearOptions(form.cycle_year).map(year => <option key={year} value={String(year)}>{year}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="new-quarter">Quarter</label>
                  <select id="new-quarter" className="form-input" value={form.quarter} disabled aria-describedby="new-cycle-hint">
                    {Object.entries(QUARTERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <p id="new-cycle-hint" className="form-hint" style={{ gridColumn: '1 / -1', margin: 0 }}>
                  Set by the call you are submitting to.{openCalls.windows.length > 1 ? ' To file under another cycle, use Change call.' : ''}
                </p>
              </div>
            )}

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
              {savedFiles.length > 0 && (
                <ul aria-label="Saved research files">
                  {savedFiles.map(file => <li key={file.id}>{file.file_name}</li>)}
                </ul>
              )}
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

          </div>
          <div hidden={step !== 1} data-submission-step="1" style={{ display: step === 1 ? 'flex' : 'none', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {/* Study dates + status — In-House Review (complete paper) only.
                On-going?/Published? are stored as is_ongoing_study /
                is_published_study (migration 036). */}
          <WaysForwardFields
            selected={futurePlanPathways}
            details={futurePlans}
            onSelectedChange={setFuturePlanPathways}
            onDetailsChange={setFuturePlans}
          />

          {draftOnly && isProposal && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="proposal-draft-start">Start Date of Study</label>
                <input id="proposal-draft-start" type="date" className="form-input" value={form.start_date} onChange={upd('start_date')} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="proposal-draft-end">Completion Date of Study</label>
                <input id="proposal-draft-end" type="date" className="form-input" value={form.end_date} onChange={upd('end_date')} />
              </div>
            </div>
          )}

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

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)' }}>
                  <h3 className="card__title" style={{ marginBottom: 'var(--space-2)' }}>
                    Funding Opportunities Self-Declaration
                  </h3>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={fundingEligibilityDeclared}
                      onChange={e => setFundingEligibilityDeclared(e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <span>I self-declare this completed paper as eligible for consideration for external funding opportunities.</span>
                  </label>
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-2)', marginBottom: 0 }}>
                    This records researcher-declared eligibility only. It does not mean funding has been awarded or verified by RMEC.
                  </p>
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    <select
                      className="form-input"
                      style={inputStyle}
                      value={entry.instructor_id || ''}
                      onChange={e => selectFacultyCoAuthor(setCoAuthorEntries, i, e.target.value)}
                      aria-label={`EVSU faculty co-author ${i + 1}`}
                    >
                      <option value="">External or unlisted co-author</option>
                      {facultyOptions.map(faculty => (
                        <option
                          key={faculty.id}
                          value={faculty.id}
                          disabled={Number(faculty.id) === Number(ownProfile?.faculty_id)
                            || facultyAlreadySelected(coAuthorEntries, i, faculty.id)}
                        >
                          {faculty.last_name}, {faculty.first_name}{faculty.department ? ` - ${faculty.department}` : ''}
                        </option>
                      ))}
                    </select>
                    <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                      <input
                        className="form-input"
                        style={inputStyle}
                        value={entry.name}
                        onChange={e => updCoAuthor(i, e.target.value)}
                        readOnly={!!entry.instructor_id}
                        placeholder="Enter an external or unlisted co-author name"
                      />
                    {coAuthorEntries.length > 1 && (
                      <button type="button" className="btn btn--ghost btn--icon btn--sm" style={{ color: 'var(--color-danger)' }} onClick={() => removeCoAuthorEntry(i)} title="Remove">
                        <i className="fas fa-times" />
                      </button>
                    )}
                    </div>
                  </div>
                </div>
              ))}
              <button type="button" className="btn btn--outline btn--sm" onClick={addCoAuthorEntry} style={{ alignSelf: 'flex-start' }}>
                <i className="fas fa-plus" /> Add Co-Author
              </button>

              {/* A co-author's DOST Survey questions appear once that co-author is
                  selected or named; an empty Co-Author slot asks nothing. */}
              {hasNamedCoAuthor && (<>
              <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
                {coAuthorEntries.map((entry, i) => !entry.name?.trim() ? null : (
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
                {coAuthorEntries.map((entry, i) => !entry.name?.trim() ? null : (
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
                {coAuthorEntries.map((entry, i) => !entry.name?.trim() ? null : (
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
                {coAuthorEntries.map((entry, i) => !entry.name?.trim() ? null : (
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
                {coAuthorEntries.map((entry, i) => !entry.name?.trim() ? null : (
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
              </>)}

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
                {savedEndorsement && <p className="text-muted">Saved endorsement · {savedEndorsement.file_name}</p>}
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
                <label className="form-label">External or unlisted proponents <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                <textarea className="form-input form-textarea" rows={2} style={inputStyle} value={form.proponents} onChange={upd('proponents')} placeholder="List collaborators who do not have an EVSU faculty account" />
              </div>

              {canTagCoAuthors && <div className="form-group" style={{ marginTop: 'var(--space-5)', marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
                  <div>
                    <label className="form-label" style={{ marginBottom: 2 }}>EVSU Faculty Co-Authors</label>
                    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: 0 }}>
                      Tagged faculty see this same proposal in their account and can log its progress updates.
                    </p>
                  </div>
                  <button type="button" className="btn btn--outline btn--sm" onClick={addProposalCoAuthor}>
                    <i className="fas fa-user-plus" /> Add Co-Author
                  </button>
                </div>

                {proposalCoAuthors.length === 0 ? (
                  <div style={{
                    padding: 'var(--space-4)', textAlign: 'center', color: 'var(--text-muted)',
                    border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-md)',
                    fontSize: 'var(--text-sm)',
                  }}>
                    No EVSU faculty co-authors tagged.
                  </div>
                ) : proposalCoAuthors.map((entry, index) => (
                  <div key={index} style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', marginTop: index ? 'var(--space-3)' : 0 }}>
                    <select
                      className="form-input"
                      style={inputStyle}
                      value={entry.instructor_id || ''}
                      onChange={e => selectFacultyCoAuthor(setProposalCoAuthors, index, e.target.value)}
                      aria-label={`Faculty co-author ${index + 1}`}
                    >
                      <option value="">Select EVSU faculty member...</option>
                      {facultyOptions.map(faculty => (
                        <option
                          key={faculty.id}
                          value={faculty.id}
                          disabled={Number(faculty.id) === Number(ownProfile?.faculty_id)
                            || facultyAlreadySelected(proposalCoAuthors, index, faculty.id)}
                        >
                          {faculty.last_name}, {faculty.first_name}{faculty.department ? ` - ${faculty.department}` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn btn--ghost btn--icon btn--sm"
                      style={{ color: 'var(--color-danger)', flexShrink: 0 }}
                      onClick={() => removeProposalCoAuthor(index)}
                      title="Remove co-author"
                      aria-label={`Remove faculty co-author ${index + 1}`}
                    >
                      <i className="fas fa-times" />
                    </button>
                  </div>
                ))}
              </div>}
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

          </div>
          {step === 2 && <section className="card" style={{ padding: 'var(--space-6)' }} aria-label="Submission summary">
            <h3>{draftOnly ? 'Review your draft' : 'Check before you submit'}</h3>
            <dl style={{ margin: 'var(--space-3) 0' }}>
              <SummaryItem label="Research title" value={form.title.trim()} empty="No title entered" />
              <SummaryItem label="Submission type" value={isProposal ? 'Research proposal' : 'Complete paper'} />
              {activeWindow && <SummaryItem label="Call" value={`${QUARTERS[form.quarter]} ${form.cycle_year}`} />}
              <SummaryItem label="Research files" value={[...savedFiles.map(file => file.file_name), ...files.map(file => file.name)].join(', ')} empty="No files attached" />
              {isProposal && <>
                <SummaryItem label="Endorsement" value={endorsementFile?.name || savedEndorsement?.file_name} empty="No endorsement attached" />
                <SummaryItem label="Presenter" value={form.presenter_name} empty="No presenter selected" />
              </>}
              {/* Co-authors are optional: listed only once one is selected. */}
              {summaryCoAuthors.length > 0 && <SummaryItem label="Co-author(s)" value={summaryCoAuthors.join(', ')} />}
            </dl>
            <p>Use the step buttons above to check or change your answers. Save as Draft keeps your work without sending it for review.</p>
            {draftOnly
              ? <p>Open your saved draft to submit it for review when a call is open.</p>
              : <p>Submit for review sends your research to the review team. Any missing requirements will be listed above.</p>}
          </section>}
          {/* Action buttons */}
          <div className="card" style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: 'var(--space-4)' }}>
            {/* Next step first, on its own row above Save as Draft. */}
            {step < 2 && (
              <div style={{ flex: '1 1 100%', display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn--primary btn--lg" disabled={saving} onClick={() => goToStep(step + 1)}
                  style={{ minWidth: 160, justifyContent: 'center' }}>
                  Next: {stepLabels[step + 1].toLowerCase()} <i className="fas fa-arrow-right" aria-hidden="true" />
                </button>
              </div>
            )}
            {(step > 0 || draftOnly) && (
              <button
                type="button"
                className="btn btn--ghost btn--lg"
                disabled={saving}
                onClick={() => step > 0 ? goToStep(step - 1) : leaveForm(draft ? backToDetails : '/research/hub?view=add')}
                style={{ flex: '1 1 160px', justifyContent: 'center' }}
              >
                <i className="fas fa-arrow-left" aria-hidden="true" /> Back
              </button>
            )}
            <button type="button" className="btn btn--ghost btn--lg" onClick={() => leaveForm(backToDetails)} style={{ flex: '1 1 160px', justifyContent: 'center' }}>
              <i className="fas fa-times" /> Cancel
            </button>
            <button type="button" className="btn btn--draft btn--lg" disabled={saving} style={{ flex: '1 1 160px', justifyContent: 'center' }} onClick={e => handleSubmit(e, 'draft')}>
              <i className="fas fa-floppy-disk" /> {draft ? 'Save Changes' : 'Save as Draft'}
            </button>
            {/* Capped by the rank's yearly requirement — Save as Draft above
                  stays enabled so the work is never lost, only held. */}
            {!draftOnly && <button
              type="submit"
              className="btn btn--primary btn--lg"
              hidden={step !== 2}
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
                : <><i className="fas fa-paper-plane" /> Submit for Review</>}
            </button>}
          </div>
        </div>
      </form>
    </div>
  );
}
