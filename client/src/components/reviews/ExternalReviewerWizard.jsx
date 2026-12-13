import { useEffect, useMemo, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import FlashMessage from '../ui/FlashMessage.jsx';
import PasswordInput from '../ui/PasswordInput.jsx';
import PasswordRequirements, { passwordProblem } from '../ui/PasswordRequirements.jsx';
import { usersApi } from '../../api/usersApi.js';
import { reviewsApi } from '../../api/reviewsApi.js';
import { callSchedulesApi } from '../../api/callSchedulesApi.js';
import { ACADEMIC_RANKS } from '../../utils/constants.js';

const initialForm = {
  first_name: '', last_name: '', institution: '', academic_rank: '',
  email: '', password: '', password_confirm: '', schedule_id: '',
  proposal_ids: [], due_date: '',
};

export default function ExternalReviewerWizard({ open, onClose, onAssigned }) {
  const [step, setStep] = useState('account');
  const [form, setForm] = useState(initialForm);
  const [access, setAccess] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [papers, setPapers] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [copied, setCopied] = useState('');

  const selectedSchedule = useMemo(
    () => schedules.find(schedule => String(schedule.id) === String(form.schedule_id)),
    [schedules, form.schedule_id]
  );
  const availablePapers = useMemo(() => {
    if (!selectedSchedule) return [];
    const stage = selectedSchedule.submission_type === 'complete_paper' ? 'in_house_review' : 'research_hearing';
    return papers.filter(paper => Number(paper.cycle_year) === Number(selectedSchedule.cycle_year)
      && Number(paper.quarter) === Number(selectedSchedule.quarter)
      && paper.submission_type === selectedSchedule.submission_type
      && paper.stage === stage);
  }, [papers, selectedSchedule]);

  useEffect(() => {
    if (!open) return;
    setStep('account');
    setForm(initialForm);
    setAccess(null);
    setError('');
    setSuccess('');
    setCopied('');
    setLoadingOptions(true);
    Promise.all([
      reviewsApi.queue({ filter: 'under_review', per_page: 100 }),
      callSchedulesApi.list(),
    ]).then(([paperResponse, scheduleResponse]) => {
      setPapers((paperResponse.data.data || []).filter(paper => ['research_hearing', 'in_house_review'].includes(paper.stage)));
      setSchedules(scheduleResponse.data.data || []);
    }).catch(() => setError('Could not load review schedules and submitted papers.'))
      .finally(() => setLoadingOptions(false));
  }, [open]);

  const change = key => event => setForm(current => ({ ...current, [key]: event.target.value }));
  const close = () => {
    if (saving) return;
    onClose();
  };
  const copy = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(''), 1800);
    } catch {
      setError('Copy failed. Select the text and copy it manually.');
    }
  };

  const submit = async event => {
    event.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      if (step === 'account') {
        if (!form.first_name.trim() || !form.last_name.trim()) throw new Error('First name and last name are required.');
        if (!form.institution.trim()) throw new Error('Institution is required.');
        const problem = passwordProblem(form.password);
        if (problem) throw new Error(problem);
        if (form.password !== form.password_confirm) throw new Error('Passwords do not match.');
        const payload = {
          email: form.email.trim(), password: form.password, password_confirm: form.password_confirm,
          role: 'external_reviewer', first_name: form.first_name.trim(), last_name: form.last_name.trim(),
          external_institution: form.institution.trim(), academic_rank: form.academic_rank || null,
        };
        const response = await usersApi.create(payload);
        setAccess({
          id: response.data.id,
          reviewerName: `${payload.first_name} ${payload.last_name}`,
          username: payload.email,
          password: payload.password,
          loginUrl: `${window.location.origin}/login?username=${encodeURIComponent(payload.email)}`,
        });
        setStep('tagging');
        setSuccess('Reviewer account created. Select the schedule and papers to tag.');
      } else if (step === 'tagging') {
        if (!selectedSchedule) throw new Error('Select a Hearing or In-House schedule.');
        if (!form.proposal_ids.length) throw new Error('Select at least one paper for the reviewer.');
        await usersApi.assignReviewerPapers(access.id, {
          schedule_id: Number(form.schedule_id), proposal_ids: form.proposal_ids,
          due_date: form.due_date || null,
        });
        const scheduleLabel = `${selectedSchedule.submission_type === 'complete_paper' ? 'In-House Review' : 'Research Hearing'} — Q${selectedSchedule.quarter} ${selectedSchedule.cycle_year}`;
        setAccess(current => ({ ...current, paperCount: form.proposal_ids.length, scheduleLabel }));
        setStep('access');
        setSuccess('Papers tagged. Give these login details directly to the reviewer.');
        onAssigned?.();
      }
    } catch (requestError) {
      setError(requestError.response?.data?.error || requestError.message || 'Could not complete reviewer setup.');
    } finally {
      setSaving(false);
    }
  };

  const footer = step === 'access' ? (
    <button type="button" className="btn btn--primary" onClick={close}>Done</button>
  ) : (
    <>
      <button type="button" className="btn btn--ghost" onClick={close}>Cancel</button>
      <button type="submit" form="external-reviewer-form" className="btn btn--primary" disabled={saving}>
        {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : step === 'account' ? 'Create Reviewer & Continue' : 'Tag Papers & Continue'}
      </button>
    </>
  );

  return (
    <Modal open={open} onClose={close} title="Assign External Reviewer" size="md" footer={footer}>
      <form id="external-reviewer-form" onSubmit={submit}>
        <FlashMessage type="danger" message={error} onClose={() => setError('')} />
        <FlashMessage type="success" message={success} onClose={() => setSuccess('')} />

        <div style={{ display: 'flex', gap: 8, marginBottom: 18 }} aria-label="Reviewer setup progress">
          {[
            ['account', '1', 'Create Reviewer'], ['tagging', '2', 'Tag Papers'], ['access', '3', 'Give Access'],
          ].map(([key, number, label]) => {
            const order = { account: 0, tagging: 1, access: 2 };
            const active = step === key;
            const complete = order[key] < order[step];
            return <div key={key} style={{ flex: 1, fontSize: 'var(--text-xs)', fontWeight: active ? 800 : 600, color: active || complete ? 'var(--color-primary)' : 'var(--text-muted)' }}>
              <span style={{ display: 'inline-grid', placeItems: 'center', width: 22, height: 22, borderRadius: 999, marginRight: 5, color: active || complete ? '#fff' : 'inherit', background: active || complete ? 'var(--color-primary)' : 'var(--bg-card-hover)' }}>
                {complete ? <i className="fas fa-check" /> : number}
              </span>{label}
            </div>;
          })}
        </div>

        {step === 'account' && <>
          <div className="form-row">
            <div className="form-group"><label className="form-label">First Name *</label><input className="form-input" value={form.first_name} onChange={change('first_name')} required /></div>
            <div className="form-group"><label className="form-label">Last Name *</label><input className="form-input" value={form.last_name} onChange={change('last_name')} required /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label className="form-label">Institution *</label><input className="form-input" value={form.institution} onChange={change('institution')} required /></div>
            <div className="form-group"><label className="form-label">Academic Rank</label><select className="form-input" value={form.academic_rank} onChange={change('academic_rank')}><option value="">Select rank…</option>{ACADEMIC_RANKS.map(rank => <option key={rank}>{rank}</option>)}</select></div>
          </div>
          <div className="form-group"><label className="form-label">Username (Email Address) *</label><input type="email" className="form-input" value={form.email} onChange={change('email')} required /></div>
          <div className="form-group"><label className="form-label">Password *</label><PasswordInput value={form.password} onChange={change('password')} required minLength={8} autoComplete="new-password" /><PasswordRequirements password={form.password} /></div>
          <div className="form-group"><label className="form-label">Confirm Password *</label><PasswordInput value={form.password_confirm} onChange={change('password_confirm')} required minLength={8} autoComplete="new-password" /></div>
        </>}

        {step === 'tagging' && <>
          <div className="form-group">
            <label className="form-label">Hearing / In-House Schedule *</label>
            <select className="form-input" value={form.schedule_id} onChange={event => setForm(current => ({ ...current, schedule_id: event.target.value, proposal_ids: [] }))} required>
              <option value="">Select schedule…</option>
              {schedules.map(schedule => <option key={schedule.id} value={schedule.id}>{schedule.submission_type === 'complete_paper' ? 'In-House Review' : 'Research Hearing'} — Q{schedule.quarter} {schedule.cycle_year}</option>)}
            </select>
            <span className="form-hint">Only papers submitted for this schedule are available.</span>
          </div>
          <div className="form-group"><label className="form-label">Review Due Date</label><input type="date" className="form-input" value={form.due_date} onChange={change('due_date')} /></div>
          <fieldset className="form-group" style={{ border: 0, padding: 0, marginInline: 0 }}>
            <legend className="form-label">Papers to Review *</legend>
            <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: 8 }}>
              {loadingOptions ? <div style={{ padding: 18, textAlign: 'center' }}><span className="spinner" /></div>
                : !selectedSchedule ? <div style={{ padding: 14, color: 'var(--text-muted)' }}>Select a schedule first.</div>
                : !availablePapers.length ? <div style={{ padding: 14, color: 'var(--text-muted)' }}>No eligible papers were submitted for this schedule.</div>
                : availablePapers.map(paper => {
                  const checked = form.proposal_ids.includes(paper.id);
                  return <label key={paper.id} style={{ display: 'flex', gap: 9, padding: '8px 6px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={checked} onChange={() => setForm(current => ({ ...current, proposal_ids: checked ? current.proposal_ids.filter(id => id !== paper.id) : [...current.proposal_ids, paper.id] }))} />
                    <span><strong style={{ display: 'block', fontSize: 'var(--text-sm)' }}>{paper.title}</strong><span className="form-hint">{paper.submission_type === 'complete_paper' ? 'In-House Review' : 'Research Hearing'} · Q{paper.quarter} {paper.cycle_year}</span></span>
                  </label>;
                })}
            </div>
          </fieldset>
        </>}

        {step === 'access' && access && <div className="card" style={{ padding: 16, borderColor: 'var(--color-success)' }}>
          <div style={{ fontWeight: 800, marginBottom: 4 }}>Login Access for {access.reviewerName}</div>
          <p className="form-hint">{access.paperCount} paper{access.paperCount === 1 ? '' : 's'} tagged for {access.scheduleLabel}. The password is shown only here and is not included in the link.</p>
          {[
            ['Login Link', access.loginUrl, 'link'], ['Username', access.username, 'username'], ['Initial Password', access.password, 'password'],
          ].map(([label, value, key]) => <div className="form-group" key={key}>
            <label className="form-label">{label}</label><div style={{ display: 'flex', gap: 8 }}><input className="form-input" value={value} readOnly /><button type="button" className="btn btn--outline btn--sm" onClick={() => copy(key, value)}><i className={`fas ${copied === key ? 'fa-check' : 'fa-copy'}`} /> {copied === key ? 'Copied' : 'Copy'}</button></div>
          </div>)}
          <button type="button" className="btn btn--primary btn--sm" onClick={() => copy('all', `Login: ${access.loginUrl}\nUsername: ${access.username}\nPassword: ${access.password}`)}><i className={`fas ${copied === 'all' ? 'fa-check' : 'fa-copy'}`} /> {copied === 'all' ? 'Credentials Copied' : 'Copy All Credentials'}</button>
        </div>}
      </form>
    </Modal>
  );
}
