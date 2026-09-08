import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { useToast } from '../components/ui/Toast.jsx';
import { getInitials, avatarColor, formatDate } from '../utils/helpers.js';
import { settingsApi } from '../api/settingsApi';
import { siteSettingsApi } from '../api/siteSettingsApi';
import { ACADEMIC_RANKS, CAMPUS_OPTIONS } from '../utils/constants.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import RubricEditor from '../components/reviews/RubricEditor.jsx';

/* ── Design-system-aware input ── */
const Input = ({ value, onChange, disabled, readOnly, type = 'text', placeholder, style }) => (
  <input
    type={type}
    value={value}
    onChange={onChange}
    disabled={disabled}
    readOnly={readOnly}
    placeholder={placeholder}
    className="form-input"
    style={{ width: '100%', opacity: disabled || readOnly ? 0.6 : 1, ...style }}
  />
);

/* ── Password input with show/hide toggle ── */
function PasswordInput({ value, onChange, placeholder }) {
  const [visible, setVisible] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <Input
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{ paddingRight: 38 }}
      />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        tabIndex={-1}
        aria-label={visible ? 'Hide password' : 'Show password'}
        style={{
          position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
          background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
          padding: 4, display: 'flex', alignItems: 'center', fontSize: '0.85rem',
        }}
      >
        <i className={`fas ${visible ? 'fa-eye-slash' : 'fa-eye'}`} />
      </button>
    </div>
  );
}

/* ── Password strength meter ── */
function PasswordStrength({ password }) {
  if (!password) return null;
  const score = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;

  const labels = ['', 'Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
  const colors = ['', '#EF4444', '#F97316', '#F59E0B', '#10B981', '#059669'];

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} style={{
            height: 4, flex: 1, borderRadius: 9999,
            background: i <= score ? colors[score] : 'var(--border-color)',
            transition: 'background 0.2s',
          }} />
        ))}
      </div>
      <p style={{ fontSize: '0.72rem', color: colors[score] || 'var(--text-muted)', marginTop: 4, fontWeight: 500 }}>
        {labels[score]}
      </p>
    </div>
  );
}

/* ── Section card ── */
function Section({ title, icon, iconBg, iconColor, children }) {
  return (
    <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-4)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 'var(--space-5)' }}>
        <div style={{
          width: 34, height: 34, borderRadius: 'var(--radius-md)',
          background: iconBg, color: iconColor,
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.9rem',
        }}>
          <i className={`fas ${icon}`} />
        </div>
        <h2 className="card__title" style={{ margin: 0 }}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

/* ── Toggle switch ── */
function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      style={{
        width: 44, height: 24, borderRadius: 12, border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        background: checked ? 'var(--color-primary)' : 'var(--border-color)',
        position: 'relative', flexShrink: 0, transition: 'background 0.2s',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span style={{
        position: 'absolute', top: 3, left: checked ? 22 : 3,
        width: 18, height: 18, borderRadius: '50%', background: '#fff',
        transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
      }} />
    </button>
  );
}

/* ── Editable instruction list (one per form type) ── */
function InstructionList({ label, items, onChange }) {
  const setAt = (i, val) => onChange(items.map((v, idx) => (idx === i ? val : v)));
  const removeAt = (i) => onChange(items.filter((_, idx) => idx !== i));
  const moveUp   = (i) => { if (i === 0) return; const a = [...items]; [a[i-1], a[i]] = [a[i], a[i-1]]; onChange(a); };
  const moveDown = (i) => { if (i === items.length - 1) return; const a = [...items]; [a[i], a[i+1]] = [a[i+1], a[i]]; onChange(a); };

  return (
    <div style={{ marginBottom: 'var(--space-5)' }}>
      <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', marginBottom: 'var(--space-3)' }}>{label}</div>
      {items.map((item, i) => (
        <div key={i} style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-2)', alignItems: 'flex-start' }}>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', paddingTop: 10, minWidth: 20, textAlign: 'right', flexShrink: 0 }}>
            {i + 1}.
          </span>
          <textarea
            className="form-input"
            style={{ flex: 1, resize: 'vertical', minHeight: 60, fontSize: 'var(--text-sm)', lineHeight: 1.6 }}
            value={item}
            onChange={e => setAt(i, e.target.value)}
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn--ghost btn--icon btn--sm"
              title="Move up"
              onClick={() => moveUp(i)}
              disabled={i === 0}
            >
              <i className="fas fa-chevron-up" />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--icon btn--sm"
              title="Move down"
              onClick={() => moveDown(i)}
              disabled={i === items.length - 1}
            >
              <i className="fas fa-chevron-down" />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--icon btn--sm"
              title="Remove item"
              style={{ color: 'var(--color-danger)' }}
              onClick={() => removeAt(i)}
            >
              <i className="fas fa-xmark" />
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        style={{ marginTop: 'var(--space-1)' }}
        onClick={() => onChange([...items, ''])}
      >
        <i className="fas fa-plus" /> Add item
      </button>
    </div>
  );
}

function InstructionsEditor({ instrProposal, setInstrProposal, instrComplete, setInstrComplete, saving, onSave }) {
  return (
    <Section title="Form Instructions" icon="fa-file-lines" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-5)' }}>
        Edit the numbered instruction lists displayed on the two submission forms.
        Changes take effect immediately for all users — no code change required.
      </p>

      <InstructionList
        label="EVSU R&D Proposal Submission — Instructions"
        items={instrProposal}
        onChange={setInstrProposal}
      />

      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)', marginBottom: 'var(--space-5)' }}>
        <InstructionList
          label="EVSU In-House Review Submission — Instructions"
          items={instrComplete}
          onChange={setInstrComplete}
        />
      </div>

      <button
        type="button"
        className="btn btn--primary"
        disabled={saving}
        onClick={onSave}
      >
        {saving
          ? <><i className="fas fa-spinner fa-spin" /> Saving…</>
          : <><i className="fas fa-floppy-disk" /> Save Instructions</>}
      </button>
    </Section>
  );
}

/* ── Main Component ── */
export default function Settings() {
  // Rubrics decide how every submission is scored, so administering them is
  // an admin act, not a coordinator one. Named apart from the `user` this
  // page already binds to the /settings payload further down.
  const { user: authUser, refreshUser } = useAuth();
  const isAdmin = authUser?.role === 'admin';
  const { data, loading, refetch } = useFetch('/settings');
  const toast = useToast();
  const photoRef = useRef();

  // The tab lives entirely in the `?tab=` query param — navigation happens
  // via the Sidebar's Settings dropdown (client/src/components/layout/Sidebar.jsx),
  // which is the only in-app tab switcher now that the page's own left nav is gone.
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'profile';
  const [savingP, setSavingP] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [savingPh, setSavingPh] = useState(false);
  const [savingN, setSavingN] = useState(false);
  const [savingInstr, setSavingInstr] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);

  // Admin-editable form instructions — fetched once when the tab is first shown.
  const { data: siteData, refetch: refetchSite } = useFetch(isAdmin ? '/site-settings' : null);
  const [instrProposal, setInstrProposal] = useState([]);
  const [instrComplete, setInstrComplete] = useState([]);
  const [instrPrefilled, setInstrPrefilled] = useState(false);

  useEffect(() => {
    if (siteData && !instrPrefilled) {
      setInstrProposal(siteData.data?.form_instructions_proposal || []);
      setInstrComplete(siteData.data?.form_instructions_complete_paper || []);
      setInstrPrefilled(true);
    }
  }, [siteData, instrPrefilled]);

  // Re-load instructions when switching to the tab.
  useEffect(() => {
    if (activeTab === 'instructions') {
      setInstrPrefilled(false);
      refetchSite?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const [profile, setProfile] = useState({
    first_name: '', last_name: '', academic_rank: '', campus: '', bio: '',
    google_scholar_url: '', orcid: '', scopus_url: '',
    h_index: '', citation_count: '', current_research_focus: '', metrics_updated_at: null,
  });
  const [pwForm, setPwForm] = useState({
    current_password: '', new_password: '', new_password_confirm: '',
  });
  const [notifPrefs, setNotifPrefs] = useState({
    proposal_updates: true,
    progress_reminders: true,
    announcements: true,
  });

  // Pre-fill once data loads
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (data && !prefilled) {
      const instr = data.faculty;
      if (instr) {
        setProfile({
          first_name: instr.first_name || '',
          last_name: instr.last_name || '',
          academic_rank: instr.academic_rank || '',
          campus: instr.campus || '',
          bio: instr.bio || '',
          google_scholar_url: instr.google_scholar_url || '',
          orcid: instr.orcid || '',
          scopus_url: instr.scopus_url || '',
          h_index: instr.h_index ?? '',
          citation_count: instr.citation_count ?? '',
          current_research_focus: instr.current_research_focus || '',
          metrics_updated_at: instr.metrics_updated_at || null,
        });
      }
      // Pre-load notification preferences if returned by server
      if (data.notification_prefs) {
        setNotifPrefs({
          proposal_updates: data.notification_prefs.proposal_updates ?? true,
          progress_reminders: data.notification_prefs.progress_reminders ?? true,
          announcements: data.notification_prefs.announcements ?? true,
        });
      }
      setPrefilled(true);
    }
  }, [data, prefilled]);

  useEffect(() => { document.title = 'Settings | EVSU RMEIMS'; }, []);

  const user = data?.user;
  const instr = data?.faculty;

  /* Profile save */
  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingP(true);
    try {
      // metrics_updated_at is read-only display data — never sent back.
      const { metrics_updated_at: _metrics_updated_at, h_index, citation_count, ...rest } = profile;
      await settingsApi.updateProfile({
        ...rest,
        h_index: h_index === '' ? null : h_index,
        citation_count: citation_count === '' ? null : citation_count,
      });
      toast.success('Profile updated successfully.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update profile.');
    } finally { setSavingP(false); }
  };

  /* Photo upload */
  const handlePhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Photo must be under 2MB.');
      return;
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handlePhotoUpload = async () => {
    if (!photoFile) return;
    setSavingPh(true);
    try {
      const fd = new FormData();
      fd.append('photo', photoFile);
      await settingsApi.uploadPhoto(fd);
      toast.success('Profile photo updated.');
      setPhotoFile(null);
      refetch();
      refreshUser();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Photo upload failed.');
    } finally { setSavingPh(false); }
  };

  /* Password save */
  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.new_password_confirm) {
      toast.error('New passwords do not match.');
      return;
    }
    if (pwForm.new_password.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }
    setSavingPw(true);
    try {
      await settingsApi.changePassword(pwForm);
      toast.success('Password changed successfully.');
      setPwForm({ current_password: '', new_password: '', new_password_confirm: '' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to change password.');
    } finally { setSavingPw(false); }
  };

  const updPw = (k) => (e) => setPwForm(f => ({ ...f, [k]: e.target.value }));

  /* Notifications save */
  const handleNotifSave = async () => {
    setSavingN(true);
    try {
      await settingsApi.saveNotificationPrefs(notifPrefs);
      toast.success('Notification preferences saved.');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save preferences.');
    } finally { setSavingN(false); }
  };

  /* Avatar display */
  const displaySrc = photoPreview
    || (user?.photo ? `/uploads/photos/${user.photo}` : null);
  const initials = getInitials(user?.first_name, user?.last_name);
  const bgColor = avatarColor((user?.first_name || '') + (user?.last_name || ''));

  return (
    <div className="content animate-in">
      {/* Header */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Settings</h1>
          <p className="content__subtitle">Manage your account and preferences.</p>
        </div>
      </div>

      {/* ── REVIEW RUBRICS TAB ── */}
          {activeTab === 'rubrics' && isAdmin && (
            <Section title="Review Rubrics" icon="fa-list-check" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
              <RubricEditor />
            </Section>
          )}

          {/* ── FORM INSTRUCTIONS TAB ── */}
          {activeTab === 'instructions' && isAdmin && (
            <InstructionsEditor
              instrProposal={instrProposal}
              setInstrProposal={setInstrProposal}
              instrComplete={instrComplete}
              setInstrComplete={setInstrComplete}
              saving={savingInstr}
              onSave={async () => {
                setSavingInstr(true);
                try {
                  await siteSettingsApi.update({
                    form_instructions_proposal: instrProposal,
                    form_instructions_complete_paper: instrComplete,
                  });
                  toast.success('Form instructions saved.');
                  refetchSite();
                } catch (err) {
                  toast.error(err.response?.data?.error || 'Failed to save instructions.');
                } finally { setSavingInstr(false); }
              }}
            />
          )}


          {/* ── PROFILE TAB ── */}
          {activeTab === 'profile' && (<>

            {/* Avatar card */}
            <Section title="Profile Photo" icon="fa-camera" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-5)' }}>
                {/* Avatar preview */}
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  {displaySrc ? (
                    <img src={displaySrc} alt="Profile" style={{
                      width: 88, height: 88, borderRadius: '50%', objectFit: 'cover',
                      border: '3px solid var(--border-color)',
                    }} />
                  ) : (
                    <div style={{
                      width: 88, height: 88, borderRadius: '50%',
                      background: bgColor, color: '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '1.75rem', fontWeight: 700,
                      border: '3px solid var(--border-color)',
                    }}>
                      {initials}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => photoRef.current?.click()}
                    style={{
                      position: 'absolute', bottom: 0, right: 0,
                      width: 26, height: 26, borderRadius: '50%',
                      background: 'var(--color-primary)', color: '#fff',
                      border: '2px solid var(--bg-card)', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '0.65rem',
                    }}
                  >
                    <i className="fas fa-pen" />
                  </button>
                  <input ref={photoRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePhotoChange} />
                </div>

                <div>
                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-3)' }}>
                    JPG, PNG or GIF · Max 2MB
                  </p>
                  <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => photoRef.current?.click()}>
                      <i className="fas fa-folder-open" /> Browse
                    </button>
                    {photoFile && (
                      <button type="button" className="btn btn--primary btn--sm" disabled={savingPh} onClick={handlePhotoUpload}>
                        {savingPh ? <><i className="fas fa-spinner fa-spin" /> Uploading…</> : <><i className="fas fa-upload" /> Upload</>}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </Section>

            {/* Profile info card */}
            <Section title="Profile Information" icon="fa-user" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
              {loading ? (
                <div style={{ padding: '32px 0', textAlign: 'center' }}>
                  <div className="spinner" style={{ margin: '0 auto' }} />
                </div>
              ) : (
                <form onSubmit={handleProfileSave}>
                  <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
                    <div className="form-group">
                      <label className="form-label">First Name <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                      <Input value={profile.first_name} onChange={e => setProfile(p => ({ ...p, first_name: e.target.value }))} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Last Name <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                      <Input value={profile.last_name} onChange={e => setProfile(p => ({ ...p, last_name: e.target.value }))} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Email</label>
                    <Input value={user?.email || ''} readOnly />
                    <p className="form-hint">Contact admin to change your email address.</p>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">Academic Rank</label>
                      <select
                        className="form-input"
                        value={profile.academic_rank}
                        onChange={e => setProfile(p => ({ ...p, academic_rank: e.target.value }))}
                      >
                        <option value="">Select rank…</option>
                        {ACADEMIC_RANKS.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label className="form-label">Department</label>
                      <Input value={instr?.department_name || instr?.department || '—'} readOnly />
                    </div>
                  </div>
                  <p className="form-hint" style={{ marginBottom: 'var(--space-5)' }}>Contact admin to update your department.</p>

                  <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
                    <label className="form-label">School/Campus</label>
                    <select
                      className="form-input"
                      value={profile.campus}
                      onChange={e => setProfile(p => ({ ...p, campus: e.target.value }))}
                    >
                      <option value="">Select campus…</option>
                      {CAMPUS_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <p className="form-hint">Shown on your public profile as School/Campus.</p>
                  </div>

                  <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
                    <label className="form-label">Currently Working On <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                    <Input
                      value={profile.current_research_focus}
                      onChange={e => setProfile(p => ({ ...p, current_research_focus: e.target.value.slice(0, 300) }))}
                      placeholder="e.g. Currently conducting a study on X, preparing Y for submission"
                    />
                    <p className="form-hint">Shown on your public profile as a short, current status line.</p>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)', marginTop: 'var(--space-5)' }}>
                    <h3 style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: 'var(--space-4)' }}>Links</h3>
                    <div className="form-group">
                      <label className="form-label">Google Scholar URL <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                      <Input
                        type="url"
                        value={profile.google_scholar_url}
                        onChange={e => setProfile(p => ({ ...p, google_scholar_url: e.target.value }))}
                        placeholder="https://scholar.google.com/citations?user=..."
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">ORCID <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                      <Input
                        value={profile.orcid}
                        onChange={e => setProfile(p => ({ ...p, orcid: e.target.value }))}
                        placeholder="e.g., 0000-0000-0000-0000"
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Scopus URL <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                      <Input
                        type="url"
                        value={profile.scopus_url}
                        onChange={e => setProfile(p => ({ ...p, scopus_url: e.target.value }))}
                        placeholder="https://www.scopus.com/authid/detail.uri?authorId=..."
                      />
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 'var(--space-5)', marginTop: 'var(--space-5)' }}>
                    <h3 style={{ fontSize: '0.875rem', fontWeight: 600, marginBottom: 'var(--space-2)' }}>Impact Metrics</h3>
                    <p className="form-hint" style={{ marginBottom: 'var(--space-4)' }}>
                      Self-reported, like a CV line — EVSU RMEIMS does not auto-fetch these from Google Scholar, Scopus or ORCID.
                    </p>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">H-Index <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                        <Input
                          type="number"
                          min="0"
                          value={profile.h_index}
                          onChange={e => setProfile(p => ({ ...p, h_index: e.target.value }))}
                          placeholder="e.g. 8"
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Citation Count <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                        <Input
                          type="number"
                          min="0"
                          value={profile.citation_count}
                          onChange={e => setProfile(p => ({ ...p, citation_count: e.target.value }))}
                          placeholder="e.g. 120"
                        />
                      </div>
                    </div>
                    <p className="form-hint">
                      {profile.metrics_updated_at
                        ? `Last updated: ${formatDate(profile.metrics_updated_at)}`
                        : 'Not yet reported.'}
                    </p>
                  </div>

                  <button type="submit" className="btn btn--primary" disabled={savingP}>
                    {savingP ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-floppy-disk" /> Save Changes</>}
                  </button>
                </form>
              )}
            </Section>
          </>)}

          {/* ── SECURITY TAB ── */}
          {activeTab === 'security' && (
            <Section title="Change Password" icon="fa-lock" iconBg="rgba(234,88,12,0.1)" iconColor="#EA580C">
              <form onSubmit={handlePasswordSave}>
                <div className="form-group">
                  <label className="form-label">Old Password <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <PasswordInput value={pwForm.current_password} onChange={updPw('current_password')} placeholder="Enter current password" />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">New Password <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                    <PasswordInput value={pwForm.new_password} onChange={updPw('new_password')} placeholder="Min. 8 characters" />
                    <PasswordStrength password={pwForm.new_password} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Confirm New Password <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                    <PasswordInput value={pwForm.new_password_confirm} onChange={updPw('new_password_confirm')} placeholder="Repeat new password" />
                    {pwForm.new_password_confirm && pwForm.new_password !== pwForm.new_password_confirm && (
                      <p style={{ fontSize: '0.72rem', color: 'var(--color-danger)', marginTop: 4 }}>
                        <i className="fas fa-times-circle" /> Passwords don't match
                      </p>
                    )}
                    {pwForm.new_password_confirm && pwForm.new_password === pwForm.new_password_confirm && (
                      <p style={{ fontSize: '0.72rem', color: 'var(--color-success)', marginTop: 4 }}>
                        <i className="fas fa-check-circle" /> Passwords match
                      </p>
                    )}
                  </div>
                </div>

                <div className="alert alert--info" style={{ marginBottom: 'var(--space-5)', fontSize: 'var(--text-sm)' }}>
                  <i className="fas fa-shield-alt" /> Password must be at least 8 characters and include uppercase, lowercase, and a number.
                </div>

                <button type="submit" className="btn btn--primary" disabled={savingPw}
                  style={{ background: savingPw ? undefined : '#EA580C' }}>
                  {savingPw ? <><i className="fas fa-spinner fa-spin" /> Updating…</> : <><i className="fas fa-key" /> Update Password</>}
                </button>
              </form>
            </Section>
          )}

          {/* ── NOTIFICATIONS TAB ── */}
          {activeTab === 'notifications' && (
            <Section title="Notification Preferences" icon="fa-bell" iconBg="rgba(217,119,6,0.1)" iconColor="var(--color-accent)">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {[
                  { id: 'proposal_updates', label: 'Proposal Updates', icon: 'fa-file-alt', desc: 'Get notified when your proposals are reviewed, approved, or require revisions.' },
                  { id: 'progress_reminders', label: 'Progress Reminders', icon: 'fa-tasks', desc: 'Receive reminders when progress reports are due for ongoing research.' },
                  { id: 'announcements', label: 'System Announcements', icon: 'fa-bullhorn', desc: 'Receive system-wide news and important platform updates.' },
                ].map(item => (
                  <div key={item.id} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: 'var(--space-4)', background: 'var(--bg-card-hover)',
                    borderRadius: 'var(--radius-md)', gap: 'var(--space-4)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)', flex: 1 }}>
                      <div style={{
                        width: 34, height: 34, borderRadius: 'var(--radius-md)', flexShrink: 0,
                        background: 'var(--color-accent-light)', color: 'var(--color-accent)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem',
                      }}>
                        <i className={`fas ${item.icon}`} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>{item.label}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.5 }}>{item.desc}</div>
                      </div>
                    </div>
                    <Toggle
                      checked={notifPrefs[item.id]}
                      onChange={v => setNotifPrefs(p => ({ ...p, [item.id]: v }))}
                    />
                  </div>
                ))}
              </div>

              <div style={{ marginTop: 'var(--space-5)' }}>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={savingN}
                  onClick={handleNotifSave}
                >
                  {savingN
                    ? <><i className="fas fa-spinner fa-spin" /> Saving…</>
                    : <><i className="fas fa-floppy-disk" /> Save Preferences</>}
                </button>
              </div>
            </Section>
          )}
    </div>
  );
}
