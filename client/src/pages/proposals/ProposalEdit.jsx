import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import api from '../../api/axios.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import AuthorPanel from '../../components/ui/AuthorPanel.jsx';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';
import {
  QUARTERS, SDG_LIST, CAMPUS_OPTIONS,
  CLUSTER_OPTIONS, PRIORITY_AGENDA_OPTIONS, SOCIOECONOMIC_OBJECTIVE_OPTIONS,
} from '../../utils/constants.js';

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

  // SDG drill-down + agenda fields — UI only for now, not yet submitted to
  // the backend (only SDG 1's targets/indicators are known so far).
  const [sdgNumber,     setSdgNumber]     = useState(null);
  const [sdgTargetCode, setSdgTargetCode] = useState(null);
  const [sdgIndicator,  setSdgIndicator]  = useState(null);
  const [cluster,        setCluster]        = useState('');
  const [priorityAgenda, setPriorityAgenda] = useState('');
  const [socioObjective, setSocioObjective] = useState('');

  const isProposal = data?.proposal?.submission_type === 'proposal';
  const selectedSdg = SDG_LIST.find(s => s.number === sdgNumber) || null;
  const selectedTarget = selectedSdg?.targets.find(t => t.code === sdgTargetCode) || null;
  const selectSdg = (number) => { setSdgNumber(number); setSdgTargetCode(null); setSdgIndicator(null); };
  const selectTarget = (code) => { setSdgTargetCode(code); setSdgIndicator(null); };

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
      setCluster(p.research_cluster || '');
      setPriorityAgenda(p.priority_agenda || '');
      setSocioObjective(p.socioeconomic_objective || '');

      const sdg = data.sdg_details?.[0];
      if (sdg) {
        setSdgNumber(sdg.sdg_number);
        setSdgTargetCode(sdg.target_code || null);
        setSdgIndicator(sdg.indicator_code || null);
      }
      setLoaded(true);
    }
  }, [data, loaded]);

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e, thenSubmitForReview = false) => {
    e.preventDefault();
    setError(''); setMissing([]); setSaving(true);
    try {
      await api.put(`/proposals/${id}`, {
        ...form,
        research_cluster:        cluster,
        priority_agenda:         priorityAgenda,
        socioeconomic_objective: socioObjective,
        sdgs: sdgNumber
          ? [{ number: sdgNumber, target_code: sdgTargetCode || null, indicator_code: sdgIndicator || null }]
          : [],
      });
      if (thenSubmitForReview) {
        await api.patch(`/proposals/${id}/submit`);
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
