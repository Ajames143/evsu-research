import { useState, useEffect, useMemo, useRef } from 'react';
import { MISSING_LABELS } from '../../utils/missingFields.js';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { canFileResearch } from '../../utils/researchFiling.js';
import { proposalsApi } from '../../api/proposalsApi';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import AuthorPanel from '../../components/ui/AuthorPanel.jsx';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';
import { QUARTERS, isFacultyEditLocked, cycleYearOptions } from '../../utils/constants.js';
import { formatDate } from '../../utils/helpers.js';
import { useOrgUnits } from '../../hooks/useOrgUnits.js';
import { useFormOptions } from '../../hooks/useFormOptions.js';
import { useUnsavedChangesWarning } from '../../hooks/useUnsavedChangesWarning.js';
import ClassificationSections from '../../components/proposals/ClassificationSections.jsx';
import WaysForwardFields from '../../components/proposals/WaysForwardFields.jsx';
import SdgAgendaSections, { SdgAgendaPicker } from '../../components/proposals/SdgAgendaSections.jsx';
import { SDG_AGENDAS, selectSdgAgenda, agendasFromOptions } from '../../utils/sdgCatalog.js';
import LoadError from '../../components/ui/LoadError.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ProgressUpdateModal from '../../components/proposals/ProgressUpdateModal.jsx';
import ProposalCreate from './ProposalCreate.jsx';
import QuickProposalForm from './QuickProposalForm.jsx';
import './ResearchHub.css';

// Mirrors ProposalCreate: Cluster, Priority Agenda and Socioeconomic
// Objective as one state object. Sustainable Development Goal is handled
// separately via urdeaAgenda/sdgSelection below, same as ProposalCreate.
const EMPTY_CLASSIFICATION = {
  cluster_ids: [], priority_agenda_ids: [], socioeconomic_objective_ids: [],
};



const storedPathways = (value) => {
  if (Array.isArray(value)) return value;
  try { return JSON.parse(value || '[]'); } catch { return []; }
};

export default function ProposalEdit({ recordEditor } = {}) {
  const params = useParams();
  const id = String(recordEditor?.id ?? params.id);
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [editDetails, setEditDetails] = useState(false);
  const research = useFetch(`/proposals/${id}`, canFileResearch(user) && !recordEditor ? { readiness: 1 } : {});
  const proposal = research.data?.proposal;
  if (recordEditor) {
    if (research.loading || research.error || String(proposal?.id) !== id) {
      return (
        <Modal open title="Edit Research" onClose={recordEditor.onClose}>
          {research.error ? <LoadError compact message={research.error} onRetry={research.refetch} />
            : research.loading ? <p role="status">Loading record…</p>
              : <p role="alert">This research record is unavailable.</p>}
        </Modal>
      );
    }
    if (!editDetails && proposal.submission_type === 'proposal' && proposal.stage === 'ongoing' &&
        proposal.status !== 'completed' && Number(proposal.progress_percent || 0) < 100) {
      return <ProgressUpdateModal proposal={proposal} onClose={recordEditor.onClose}
        onSaved={recordEditor.onSaved} onEditDetails={() => setEditDetails(true)} />;
    }
    return <ProposalEditDetails key={id} id={id} data={research.data} recordEditor={recordEditor} />;
  }
  if (research.loading) return <ProposalDetailSkeleton />;
  if (research.error) return <LoadError message={research.error} onRetry={research.refetch} />;
  if (!proposal || String(proposal.id) !== id) return null;
  // Faculty can't change a record while ORME is reviewing it or once it is closed.
  if (isFacultyEditLocked(user, proposal)) {
    const closed = ['rejected', 'terminated'].includes(proposal.stage);
    return (
      <div className="content animate-in">
        <div className="card" role="alert">
          <h1 className="content__title">This research can't be edited</h1>
          <p className="content__subtitle">
            {closed
              ? 'This research is closed and can no longer be edited.'
              : 'It is with ORME for review. If something needs to change, ask ORME to return it for revision.'}
          </p>
          <Link to={`/research/${id}`} className="btn btn--neutral btn--sm">
            <i className="fas fa-arrow-left" /> Back to research
          </Link>
        </div>
      </div>
    );
  }
  // A filer working on their own draft gets the filing form. For faculty the API
  // already limits this to drafts they author; an admin or coordinator with a
  // faculty profile also manages others' records, so only their own drafts open here.
  const filesThisDraft = user?.role === 'faculty' || (canFileResearch(user) && (
    Number(proposal.instructor_id) === Number(user.instructor_id) ||
    (research.data?.authors || []).some(a => Number(a.instructor_id) === Number(user.instructor_id))
  ));
  if (filesThisDraft && ['draft', 'revision'].includes(proposal.status)) {
    const mode = searchParams.get('mode');
    const canTagCoAuthors = Number(proposal.instructor_id) === Number(user.instructor_id);
    if (mode === 'summary') {
      return <QuickProposalForm key={id} draftData={research.data} canTagCoAuthors={canTagCoAuthors} />;
    }
    if (mode === 'gaps') {
      return <ProposalCreate key={id} draftType={proposal.submission_type} draftData={research.data}
        canTagCoAuthors={canTagCoAuthors} />;
    }

    const formName = proposal.submission_type === 'complete_paper' ? 'In-House Review' : 'R&D Proposal';
    return (
      <div className="content animate-in">
        <div className="content__header">
          <div>
            <h1 className="content__title">Edit research</h1>
            <p className="content__subtitle">{proposal.title}</p>
          </div>
        </div>
        {/* Editing a draft fills in what is still missing in its full form. */}
        <div className="stack stack--tight research-form-choices">
          <Link className="btn btn--lg research-form-choice" data-color={proposal.submission_type === 'complete_paper' ? 'blue' : 'maroon'} to="?mode=gaps">
            Fill missing fields in {formName}
          </Link>
          <Link className="btn btn--ghost" to={`/research/${id}`}>Cancel</Link>
        </div>
      </div>
    );
  }
  return <ProposalEditDetails key={id} id={id} data={research.data} />;
}

function ProposalEditDetails({ id, data, recordEditor }) {
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames } = useOrgUnits();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const [form, setF] = useState({
    title: '',
    budget: '', funding_source: '',
    start_date: '', end_date: '', venue: '', host: '', cycle_year: '', quarter: '',
    presenter_name: '', presenter_campus: '', presenter_college: '', proponents: '',
  });
  const [error,   setError]   = useState('');
  const [missing, setMissing] = useState([]);
  const [saving,  setSaving]  = useState(false);
  // The "not ready" list sits above a long form; bring it into view when it
  // appears, since the user is down at the Save button.
  const missingRef = useRef(null);
  useEffect(() => {
    if (missing.length) missingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [missing]);
  const [loaded,  setLoaded]  = useState(false);
  const [futurePlanPathways, setFuturePlanPathways] = useState([]);
  const [futurePlans, setFuturePlans] = useState('');

  // Set by any edit inside the form; guards reloads, Back and Cancel against lost work.
  const [dirty, setDirty] = useState(false);
  const allowNavigation = useUnsavedChangesWarning(dirty);

  const leaveForm = async () => {
    if (!recordEditor) {
      navigate(`/research/${id}`);
      return;
    }
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else recordEditor.onClose();
  };

  // Cluster, Priority Agenda and Socioeconomic Objective — backed by the
  // admin-editable form_options catalogue and saved with the rest of the form.
  const { lists: optionLists } = useFormOptions();
  // The SDG agenda table from the Proposal form's editable catalogue (migration 093).
  const agendas = useMemo(
    () => agendasFromOptions(optionLists, SDG_AGENDAS.filter(a => a.agenda !== 'Waray Culture and the Arts')),
    [optionLists]
  );
  const [classification, setClassification] = useState(EMPTY_CLASSIFICATION);
  const setClassificationField = (field, ids) => setClassification(c => ({ ...c, [field]: ids }));

  // Sustainable Development Goal — same agenda -> target -> indicator state
  // and hide/show cards ProposalCreate uses (SdgAgendaPicker/SdgAgendaSections).
  const [urdeaAgenda, setUrdeaAgenda] = useState('');
  const [sdgSelection, setSdgSelection] = useState({});
  const setSdgChoice = (field, choice) => setSdgSelection(s => ({ ...s, [field]: choice }));
  const handleUrdeaAgendaChange = (v) => {
    setUrdeaAgenda(v);
    setSdgSelection(s => selectSdgAgenda(s, v, agendas));
  };

  const isProposal = data?.proposal?.submission_type === 'proposal';

  // Pre-populate form from fetched proposal
  useEffect(() => {
    if (data?.proposal && !loaded) {
      const p = data.proposal;
      setF({
        title:              p.title || '',
        budget:             p.budget || '',
        funding_source:     p.funding_source || '',
        start_date:         p.start_date ? p.start_date.substring(0, 10) : '',
        end_date:           p.end_date   ? p.end_date.substring(0, 10) : '',
        venue:              p.venue || '',
        host:               p.host || '',
        cycle_year:         p.cycle_year || '',
        quarter:            p.quarter || '',
        presenter_name:     p.presenter_name || '',
        presenter_campus:   p.presenter_campus || '',
        presenter_college:  p.presenter_college || '',
        proponents:         p.proponents || '',
      });
      setFuturePlanPathways(storedPathways(p.future_plan_pathways));
      setFuturePlans(p.future_plans || '');
      // Every saved selection, from the junction table the detail endpoint
      // returns as form_options. Options an admin has since deactivated come
      // back too, so editing an old proposal doesn't silently drop them.
      const selected = { ...EMPTY_CLASSIFICATION };
      for (const option of data.form_options || []) {
        const field = `${option.list_key}_ids`;
        if (selected[field]) selected[field] = [...selected[field], option.id];
      }
      setClassification(selected);

      if (p.urdea_agenda) {
        setUrdeaAgenda(p.urdea_agenda);
        // Keyed by the agenda's own name, as agendasFromOptions keys it.
        if (p.urdea_target) {
          setSdgSelection({ [p.urdea_agenda]: { target: p.urdea_target, indicator: p.urdea_indicator || '' } });
        }
      }
      setLoaded(true);
    }
  }, [data, loaded]);

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e, thenSubmitForReview = false) => {
    e.preventDefault();
    setError(''); setMissing([]); setSaving(true);
    try {
      const agendaEntry = agendas.find(a => a.agenda === urdeaAgenda);
      const { target: urdeaTarget = '', indicator: urdeaIndicator = '' } = (agendaEntry && sdgSelection[agendaEntry.field]) || {};
      await proposalsApi.update(id, {
        ...form, ...classification,
        future_plan_pathways: futurePlanPathways,
        future_plans: futurePlans,
        urdea_agenda: urdeaAgenda || null,
        urdea_target: urdeaTarget || null,
        urdea_indicator: agendaEntry?.targets.some(t => t.value === urdeaTarget) ? (urdeaIndicator || null) : null,
      });
      if (thenSubmitForReview) {
        await proposalsApi.submit(id);
        toast.success('Proposal saved and submitted for review.');
      } else if (!recordEditor) {
        toast.success('Proposal updated successfully.');
      }
      allowNavigation();
      if (recordEditor) recordEditor.onSaved();
      else navigate(`/research/${id}`);
    } catch (err) {
      if (err.response?.status === 422 && err.response.data?.missing) {
        setMissing(err.response.data.missing);
        setError(err.response.data.error || 'Proposal is not ready to submit.');
      } else {
        setError(err.response?.data?.error || 'Failed to update proposal.');
      }
    } finally { setSaving(false); }
  };


  const proposal = data?.proposal;
  if (!proposal) return null;

  const existingDocs = data?.documents || [];
  const canSubmitForReview = !recordEditor && ['draft', 'revision'].includes(proposal.status);

  const inputStyle = { width: '100%' };

  const content = (
    <div className="content animate-in">
      {!recordEditor && <div className="content__header">
        <div>
          <h1 className="content__title">Edit Proposal</h1>
          <p className="content__subtitle">
            Update your research proposal details.
            <span style={{ marginLeft: 'var(--space-3)' }}>
              <StatusBadge status={proposal.status} />
            </span>
          </p>
        </div>
        <button className="btn btn--ghost" onClick={leaveForm}>
          <i className="fas fa-arrow-left" /> Back to Proposal
        </button>
      </div>}

      <FlashMessage inline={Boolean(recordEditor)} type="danger" message={error} onClose={() => setError('')} />

      {missing.length > 0 && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-5)' }} ref={missingRef} role="alert">
          <strong>Not ready to submit yet:</strong>
          <ul style={{ margin: 'var(--space-2) 0 0', paddingLeft: 'var(--space-5)' }}>
            {missing.map(m => <li key={m}>{MISSING_LABELS[m] || m}</li>)}
          </ul>
        </div>
      )}

      <p role="status" className="text-muted">{dirty ? "Unsaved changes - save before leaving." : "No unsaved changes."}</p>
      <form onSubmit={handleSubmit} onChangeCapture={() => setDirty(true)}>
        <div className="split">

          {/* Left column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Basic Information</h3>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Cycle Year</label>
                  <select className="form-input" style={inputStyle} value={form.cycle_year} onChange={upd('cycle_year')}>
                    <option value="">Not set</option>
                    {cycleYearOptions(form.cycle_year).map(y => <option key={y} value={String(y)}>{y}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Quarter</label>
                  <select className="form-input" style={inputStyle} value={form.quarter} onChange={upd('quarter')}>
                    <option value="">Not set</option>
                    {Object.entries(QUARTERS).map(([q, label]) => <option key={q} value={q}>{label}</option>)}
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Research Title <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <input className="form-input" style={inputStyle} value={form.title} onChange={upd('title')} required placeholder="Enter the full title of your research" />
              </div>
            </div>

            {/* Presenter — proposals only */}
            {isProposal && (
              <div className="card" style={{ padding: 'var(--space-6)' }}>
                <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Presenter</h3>

                <div className="form-group">
                  <label className="form-label">Name of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <input className="form-input" style={inputStyle} value={form.presenter_name} onChange={upd('presenter_name')} placeholder="Surname, First Name, M.I." />
                </div>

                <div className="form-group">
                  <label className="form-label">Campus of Presenter <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                    {campusNames.map(c => (
                      <label key={c} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                        <input type="radio" name="presenter_campus" value={c} checked={form.presenter_campus === c}
                               onChange={upd('presenter_campus')}
                               onClick={() => { if (form.presenter_campus === c) setF(f => ({ ...f, presenter_campus: '' })); }} />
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

            {/* Sustainable Development Goal — same agenda -> target ->
                  indicator hide/show cards the submission form renders, so
                  editing offers exactly the options and rules it did. */}
            {isProposal && (
              <>
                <SdgAgendaPicker
                  title="Sustainable Development Goal"
                  questionLabel="Sustainable Development Goal"
                  values={agendas.map(a => a.agenda)}
                  agenda={urdeaAgenda}
                  onSelect={handleUrdeaAgendaChange}
                />
                <SdgAgendaSections
                  agenda={urdeaAgenda}
                  selection={sdgSelection}
                  onChange={setSdgChoice}
                  agendas={agendas}
                />
              </>
            )}

            {/* The remaining three classification sections — Cluster,
                  Priority Agenda and Socioeconomic Objective. Same component
                  the submission form renders, so editing offers exactly the
                  options and rules it did. */}
            {isProposal && (
              <ClassificationSections
                lists={optionLists}
                selection={classification}
                onChange={setClassificationField}
              />
            )}

            {/* Existing Documents */}
            {existingDocs.length > 0 && (
              <div className="card" style={{ padding: 'var(--space-6)' }}>
                <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Existing Documents</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {existingDocs.map(doc => (
                    <div key={doc.id} style={{
                      display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                      padding: 'var(--space-3)', background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)',
                    }}>
                      <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
                      <span style={{ flex: 1, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>{doc.file_name}</span>
                      <a href={`/${doc.file_path}`} target="_blank" rel="noreferrer" className="btn btn--ghost btn--sm">
                        <i className="fas fa-download" /> Download
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Research Details</h3>

              <div className="form-group">
                <label className="form-label">Budget (₱)</label>
                <input type="number" className="form-input" style={inputStyle} value={form.budget} onChange={upd('budget')} min={0} placeholder="0.00" />
              </div>

              <div className="form-group">
                <label className="form-label">Funding Source</label>
                <input className="form-input" style={inputStyle} value={form.funding_source} onChange={upd('funding_source')} placeholder="e.g. CHED, Institutional, etc." />
              </div>

              <div className="form-group">
                <label className="form-label">Start Date</label>
                <input type="date" className="form-input" style={inputStyle} value={form.start_date} onChange={upd('start_date')} />
              </div>

              <div className="form-group">
                <label className="form-label">End Date</label>
                <input type="date" className="form-input" style={inputStyle} value={form.end_date} onChange={upd('end_date')} />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="proposal-venue">Venue</label>
                <input id="proposal-venue" type="text" className="form-input" style={inputStyle} value={form.venue} onChange={upd('venue')} maxLength={500} />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="proposal-host">Host</label>
                <input id="proposal-host" type="text" className="form-input" style={inputStyle} value={form.host} onChange={upd('host')} maxLength={500} />
              </div>
            </div>

            <WaysForwardFields
              selected={futurePlanPathways}
              details={futurePlans}
              onSelectedChange={setFuturePlanPathways}
              onDetailsChange={setFuturePlans}
            />

            {/* Authors */}
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-4)' }}>
                <i className="fas fa-user-friends" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
                Authors
              </h3>
              <AuthorPanel proposalId={proposal.id} />
            </div>

            {/* Reviewer Comments (if revision status) */}
            {proposal.status === 'revision' && data?.reviews?.length > 0 && (
              <div className="card" style={{ padding: 'var(--space-6)', borderLeft: '3px solid var(--color-warning)' }}>
                <h3 className="card__title" style={{ marginBottom: 'var(--space-4)', color: 'var(--color-warning)' }}>
                  <i className="fas fa-comment-dots" /> Reviewer Comments
                </h3>
                {data.reviews.slice(-3).map((r, i) => (
                  <div key={i} style={{
                    padding: 'var(--space-3)', background: 'var(--bg-card-hover)',
                    borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-3)',
                    fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6,
                  }}>
                    <p style={{ margin: 0 }}>{r.comments}</p>
                    <small style={{ color: 'var(--text-muted)' }}>
                      — {r.reviewer_first_name || 'Reviewer'} · {formatDate(r.created_at)}
                    </small>
                  </div>
                ))}
              </div>
            )}

            {/* Action buttons */}
            <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {canSubmitForReview && (
                <button type="button" className="btn btn--primary" disabled={saving} style={{ justifyContent: 'center' }}
                        onClick={e => handleSubmit(e, true)}>
                  {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : <><i className="fas fa-paper-plane" /> Save &amp; Submit for Review</>}
                </button>
              )}
              <button type="submit" className={`btn ${canSubmitForReview ? 'btn--ghost' : 'btn--primary'}`} disabled={saving} style={{ justifyContent: 'center' }}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Changes</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={leaveForm} style={{ justifyContent: 'center' }}>
                <i className="fas fa-times" /> Cancel
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
  if (!recordEditor) return content;
  if (confirmDiscard) {
    const keepEditing = () => setConfirmDiscard(false);
    return (
      <Modal open title="Discard your changes?" onClose={keepEditing} footer={<>
        <button type="button" className="btn btn--ghost" onClick={keepEditing}>Keep editing</button>
        <button type="button" className="btn btn--danger" onClick={recordEditor.onClose}>Discard changes</button>
      </>}>
        <p>Your changes have not been saved.</p>
      </Modal>
    );
  }
  return <Modal open title="Edit Research" onClose={leaveForm} size="xl">{content}</Modal>;
}
