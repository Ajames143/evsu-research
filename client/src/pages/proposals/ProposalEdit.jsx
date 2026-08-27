import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import { proposalsApi } from '../../api/proposalsApi';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import AuthorPanel from '../../components/ui/AuthorPanel.jsx';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';
import { QUARTERS, CAMPUS_OPTIONS } from '../../utils/constants.js';
import { useFormOptions } from '../../hooks/useFormOptions.js';
import ClassificationSections from '../../components/proposals/ClassificationSections.jsx';
import SdgAgendaSections, { SdgAgendaPicker } from '../../components/proposals/SdgAgendaSections.jsx';
import { SDG_AGENDAS, PROPOSAL_SDG_AGENDA_VALUES, selectSdgAgenda } from '../../utils/sdgCatalog.js';

// Mirrors ProposalCreate: Cluster, Priority Agenda and Socioeconomic
// Objective as one state object. Sustainable Development Goal is handled
// separately via urdeaAgenda/sdgSelection below, same as ProposalCreate.
const EMPTY_CLASSIFICATION = {
  cluster_ids: [], priority_agenda_ids: [], socioeconomic_objective_ids: [],
};

const MISSING_LABELS = {
  profile:            'Complete your researcher profile (name and department).',
  quarter:            'Select the cycle year and quarter.',
  author:             'Add at least a lead author.',
  title:              'Enter a research title.',
  documents:          'Attach the required file for this submission type.',
  presenter_name:     'Enter the presenter\'s name.',
  presenter_campus:   'Select the presenter\'s campus.',
  presenter_college:  'Enter the presenter\'s college.',
  endorsement:        'Attach the endorsement PDF from the college dean / external campus director.',
};

const currentYear = new Date().getFullYear();
const YEAR_OPTIONS = [currentYear - 1, currentYear, currentYear + 1];

export default function ProposalEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, loading, error: fetchError } = useFetch(`/proposals/${id}`);

  const [form, setF] = useState({
    title: '', abstract: '', objectives: '', methodology: '',
    expected_output: '', budget: '', funding_source: '',
    start_date: '', end_date: '', cycle_year: '', quarter: '',
    presenter_name: '', presenter_campus: '', presenter_college: '', proponents: '',
  });
  const [error,   setError]   = useState('');
  const [missing, setMissing] = useState([]);
  const [saving,  setSaving]  = useState(false);
  const [loaded,  setLoaded]  = useState(false);

  // Cluster, Priority Agenda and Socioeconomic Objective — backed by the
  // admin-editable form_options catalogue and saved with the rest of the form.
  const { lists: optionLists } = useFormOptions();
  const [classification, setClassification] = useState(EMPTY_CLASSIFICATION);
  const setClassificationField = (field, ids) => setClassification(c => ({ ...c, [field]: ids }));

  // Sustainable Development Goal — same agenda -> target -> indicator state
  // and hide/show cards ProposalCreate uses (SdgAgendaPicker/SdgAgendaSections).
  const [urdeaAgenda, setUrdeaAgenda] = useState('');
  const [sdgSelection, setSdgSelection] = useState({});
  const setSdgChoice = (field, choice) => setSdgSelection(s => ({ ...s, [field]: choice }));
  const handleUrdeaAgendaChange = (v) => {
    setUrdeaAgenda(v);
    setSdgSelection(s => selectSdgAgenda(s, v));
  };

  const isProposal = data?.proposal?.submission_type === 'proposal';

  // Pre-populate form from fetched proposal
  useEffect(() => {
    if (data?.proposal && !loaded) {
      const p = data.proposal;
      setF({
        title:              p.title || '',
        abstract:           p.abstract || '',
        objectives:         p.objectives || '',
        methodology:        p.methodology || '',
        expected_output:    p.expected_output || '',
        budget:             p.budget || '',
        funding_source:     p.funding_source || '',
        start_date:         p.start_date ? p.start_date.substring(0, 10) : '',
        end_date:           p.end_date   ? p.end_date.substring(0, 10) : '',
        cycle_year:         p.cycle_year || '',
        quarter:            p.quarter || '',
        presenter_name:     p.presenter_name || '',
        presenter_campus:   p.presenter_campus || '',
        presenter_college:  p.presenter_college || '',
        proponents:         p.proponents || '',
      });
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
        const agendaEntry = SDG_AGENDAS.find(a => a.agenda === p.urdea_agenda);
        if (agendaEntry && p.urdea_target) {
          setSdgSelection({ [agendaEntry.field]: { target: p.urdea_target, indicator: p.urdea_indicator || '' } });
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
      const agendaEntry = SDG_AGENDAS.find(a => a.agenda === urdeaAgenda);
      const { target: urdeaTarget = '', indicator: urdeaIndicator = '' } = (agendaEntry && sdgSelection[agendaEntry.field]) || {};
      await proposalsApi.update(id, {
        ...form, ...classification,
        urdea_agenda: urdeaAgenda || null,
        urdea_target: urdeaTarget || null,
        urdea_indicator: agendaEntry?.targets.some(t => t.value === urdeaTarget) ? (urdeaIndicator || null) : null,
      });
      if (thenSubmitForReview) {
        await proposalsApi.submit(id);
        toast.success('Proposal saved and submitted for review.');
      } else {
        toast.success('Proposal updated successfully.');
      }
      navigate(`/research/${id}`);
    } catch (err) {
      if (err.response?.status === 422 && err.response.data?.missing) {
        setMissing(err.response.data.missing);
        setError(err.response.data.error || 'Proposal is not ready to submit.');
      } else {
        setError(err.response?.data?.error || 'Failed to update proposal.');
      }
    } finally { setSaving(false); }
  };

  if (loading) return <ProposalDetailSkeleton />;
  if (fetchError) return <div className="alert alert--danger">{fetchError}</div>;

  const proposal = data?.proposal;
  if (!proposal) return null;

  const existingDocs = data?.documents || [];
  const canEdit = ['draft', 'revision'].includes(proposal.status);

  const inputStyle = { width: '100%' };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Edit Proposal</h1>
          <p className="content__subtitle">
            Update your research proposal details.
            <span style={{ marginLeft: 'var(--space-3)' }}>
              <StatusBadge status={proposal.status} />
            </span>
          </p>
        </div>
        <button className="btn btn--ghost" onClick={() => navigate(`/research/${id}`)}>
          <i className="fas fa-arrow-left" /> Back to Proposal
        </button>
      </div>

      {!canEdit && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-5)' }}>
          <i className="fas fa-lock" /> This proposal is currently <strong>{proposal.status}</strong> and some fields may not be editable.
        </div>
      )}

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {missing.length > 0 && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-5)' }}>
          <strong>Not ready to submit yet:</strong>
          <ul style={{ margin: 'var(--space-2) 0 0', paddingLeft: 'var(--space-5)' }}>
            {missing.map(m => <li key={m}>{MISSING_LABELS[m] || m}</li>)}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit}>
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
                    {YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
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

              <div className="form-group">
                <label className="form-label">Abstract <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <textarea className="form-input form-textarea" rows={5} style={inputStyle} value={form.abstract} onChange={upd('abstract')} placeholder="A brief summary of your research (150–300 words)" />
                <span className="form-hint">{form.abstract.split(/\s+/).filter(Boolean).length} words</span>
              </div>

              <div className="form-group">
                <label className="form-label">Objectives <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <textarea className="form-input form-textarea" rows={5} style={inputStyle} value={form.objectives} onChange={upd('objectives')} placeholder="List your research objectives (one per line)" />
              </div>

              <div className="form-group">
                <label className="form-label">Methodology <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <textarea className="form-input form-textarea" rows={5} style={inputStyle} value={form.methodology} onChange={upd('methodology')} placeholder="Describe your research methodology" />
              </div>

              <div className="form-group">
                <label className="form-label">Expected Output</label>
                <textarea className="form-input form-textarea" rows={3} style={inputStyle} value={form.expected_output} onChange={upd('expected_output')} placeholder="What are the expected deliverables?" />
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
                    {CAMPUS_OPTIONS.map(c => (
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
                  values={PROPOSAL_SDG_AGENDA_VALUES}
                  agenda={urdeaAgenda}
                  onSelect={handleUrdeaAgendaChange}
                />
                <SdgAgendaSections
                  agenda={urdeaAgenda}
                  selection={sdgSelection}
                  onChange={setSdgChoice}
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
            </div>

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
                      — {r.reviewer_first_name || 'Reviewer'} · {new Date(r.created_at).toLocaleDateString()}
                    </small>
                  </div>
                ))}
              </div>
            )}

            {/* Action buttons */}
            <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {canEdit && (
                <button type="button" className="btn btn--primary" disabled={saving} style={{ justifyContent: 'center' }}
                        onClick={e => handleSubmit(e, true)}>
                  {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : <><i className="fas fa-paper-plane" /> Save &amp; Submit for Review</>}
                </button>
              )}
              <button type="submit" className={`btn ${canEdit ? 'btn--ghost' : 'btn--primary'}`} disabled={saving} style={{ justifyContent: 'center' }}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Changes</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => navigate(`/research/${id}`)} style={{ justifyContent: 'center' }}>
                <i className="fas fa-times" /> Cancel
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
