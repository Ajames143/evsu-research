import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { useToast } from '../components/ui/Toast.jsx';
import { getInitials, avatarColor, formatDate } from '../utils/helpers.js';
import { settingsApi } from '../api/settingsApi';
import { ACADEMIC_RANKS, HIGHEST_DEGREES, ROLE_LABELS } from '../utils/constants.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import RubricEditor from '../components/reviews/RubricEditor.jsx';
import { FEATURES } from '../config/features.js';
import FormInstructionsEditor from '../components/config/FormInstructionsEditor.jsx';
import PasswordInput from '../components/ui/PasswordInput.jsx';
import PasswordRequirements, { passwordProblem } from '../components/ui/PasswordRequirements.jsx';
import LoadError from '../components/ui/LoadError.jsx';

/* ── Design-system-aware input ── */
/**
 * The sections a user picks between. Review Rubrics and Form Instructions live
 * in System Configuration now, so they are not offered here — but their
 * `?tab=` links still render, and LEGACY_TABS names them for the dropdown when
 * one is opened directly.
 */
const TABS = [
  { key: 'profile',       label: 'Profile',       icon: 'fa-user' },
  { key: 'security',      label: 'Security',      icon: 'fa-lock' },
  { key: 'notifications', label: 'Notifications', icon: 'fa-bell' },
];

const LEGACY_TABS = {
  rubrics:      { key: 'rubrics',      label: 'Review Rubrics',    icon: 'fa-list-check' },
  instructions: { key: 'instructions', label: 'Form Instructions', icon: 'fa-file-lines' },
};

const Input = ({ id, value, onChange, disabled, readOnly, required, maxLength, type = 'text', placeholder, style }) => (
  <input
    id={id}
    required={required}
    maxLength={maxLength}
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

/* ── Password strength meter ── */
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

/* ── Main Component ── */
export default function Settings() {
  // Rubrics decide how every submission is scored, so administering them is
  // an admin act, not a coordinator one. Named apart from the `user` this
  // page already binds to the /settings payload further down.
  const { user: authUser, refreshUser } = useAuth();
  const isAdmin = authUser?.role === 'admin';
  const isOfficer = authUser?.role === 'monitoring_viewer';
  const { data, loading, error: loadError, refetch } = useFetch('/settings');
  const toast = useToast();
  const photoRef = useRef();

  // The tab lives entirely in the `?tab=` query param; the dropdown below the
  // header is the in-app switcher now that the Sidebar's Settings entry is a
  // single link.
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'profile';
  // A legacy ?tab= keeps working and gets its own entry in the dropdown.
  const tabOptions = TABS.some(t => t.key === activeTab)
    ? TABS
    : [...TABS, LEGACY_TABS[activeTab]].filter(Boolean);
  const activeOption = tabOptions.find(t => t.key === activeTab) || TABS[0];
  const [savingP, setSavingP] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [savingPh, setSavingPh] = useState(false);
  const [savingN, setSavingN] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);

  const [profile, setProfile] = useState({
    first_name: '', last_name: '', academic_rank: '', highest_degree: '', bio: '',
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
      // An M&E Officer from the faculty roster keeps their name on faculty;
      // any other officer keeps it on the officer profile.
      // An account with no faculty row keeps its name on account_profile.
      const instr = data.faculty || data.officer || data.account_profile;
      if (instr) {
        setProfile({
          first_name: instr.first_name || '',
          last_name: instr.last_name || '',
          academic_rank: instr.academic_rank || '',
          highest_degree: instr.highest_degree || '',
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

  const user = data?.user;
  const instr = data?.faculty;
  // The ORME admin login and ORME staff have no faculty row: their profile is
  // an account profile, and this page is their My Profile.
  const isAccountOnly = Boolean(data?.account_profile);
  const pageTitle = isAccountOnly && activeTab === 'profile' ? 'My Profile' : 'Settings';

  useEffect(() => { document.title = `${pageTitle} | EVSU RMEIMS`; }, [pageTitle]);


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

  /* M&E Officer profile save — the officer edits only their name. */
  const handleOfficerProfileSave = async (e) => {
    e.preventDefault();
    setSavingP(true);
    try {
      await settingsApi.updateProfile({ first_name: profile.first_name, last_name: profile.last_name });
      toast.success('Profile updated. Your new name shows in the menu the next time you sign in.');
      refetch();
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
    const pwProblem = passwordProblem(pwForm.new_password);
    if (pwProblem) {
      toast.error(pwProblem);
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
          <h1 className="content__title">{pageTitle}</h1>
          <p className="content__subtitle">
            {pageTitle === 'My Profile' ? 'Your name, photo and account details.' : 'Manage your account and preferences.'}
          </p>
        </div>
      </div>

      <div className="cluster" style={{ gap: 12, marginBottom: 'var(--space-5)', alignItems: 'center' }}>
        <span style={{
          fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.06em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
        }}>
          <i className={`fas ${activeOption.icon}`} style={{ marginRight: 8 }} />
          Section
        </span>
        <div style={{ flexBasis: '16rem', maxWidth: '20rem' }}>
          <select
            className="form-select"
            aria-label="Settings section"
            value={activeOption.key}
            /* `replace` so switching sections does not fill the back stack. */
            onChange={e => setSearchParams({ tab: e.target.value }, { replace: true })}
          >
            {tabOptions.map(tab => (
              <option key={tab.key} value={tab.key}>{tab.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ── REVIEW RUBRICS TAB ── */}
          {activeTab === 'rubrics' && isAdmin && FEATURES.evaluatorScoring && (
            <Section title="Review Rubrics" icon="fa-list-check" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
              <RubricEditor />
            </Section>
          )}

          {/* ── FORM INSTRUCTIONS TAB ──
              Same editor System Configuration mounts; it owns its own load
              and save, so this tab only has to place it. */}
          {activeTab === 'instructions' && isAdmin && (
            <Section title="Form Instructions" icon="fa-file-lines" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
              <FormInstructionsEditor />
            </Section>
          )}


          {/* ── PROFILE TAB ── */}
          {activeTab === 'profile' && isOfficer && (
            <Section title="Profile Information" icon="fa-user" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
              {loading ? <p role="status">Loading profile…</p>
                : loadError ? <LoadError compact message={loadError} onRetry={refetch} />
                : (
                  <form onSubmit={handleOfficerProfileSave}>
                    <div className="form-row" style={{ marginBottom: 'var(--space-4)' }}>
                      <div className="form-group">
                        <label className="form-label" htmlFor="officer-first-name">First Name <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                        <Input id="officer-first-name" value={profile.first_name} maxLength={100} required
                          onChange={e => setProfile(p => ({ ...p, first_name: e.target.value }))} />
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="officer-last-name">Last Name <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                        <Input id="officer-last-name" value={profile.last_name} maxLength={100} required
                          onChange={e => setProfile(p => ({ ...p, last_name: e.target.value }))} />
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label" htmlFor="officer-role">Role</label>
                        <Input id="officer-role" value="Monitoring and Evaluation Officer" readOnly />
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="officer-email">Email</label>
                        <Input id="officer-email" value={user?.email || ''} readOnly />
                        <p className="form-hint">Contact admin to change your email address.</p>
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" className="btn btn--primary" disabled={savingP}>
                        {savingP ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Profile</>}
                      </button>
                    </div>
                  </form>
                )}
            </Section>
          )}
          {activeTab === 'profile' && !isOfficer && (<>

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

            {/* Account profile — an account with no faculty row (the ORME
                admin login, ORME staff). Rank, degree and research metrics
                belong to a faculty profile it does not have. */}
            {isAccountOnly && (
              <Section title="Account Information" icon="fa-user-shield" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
                <div>
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label" htmlFor="account-role">Role</label>
                      <Input id="account-role" value={ROLE_LABELS[user?.role] || user?.role || ''} readOnly />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="account-position">Position</label>
                      <Input id="account-position" value={user?.position || '—'} readOnly />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="account-email">Email</label>
                    <Input id="account-email" value={user?.email || ''} readOnly />
                    <p className="form-hint">Role, position and email are changed from User Management.</p>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label" htmlFor="account-last-login">Last Sign-in</label>
                      <Input id="account-last-login" value={user?.last_login ? formatDate(user.last_login) : '—'} readOnly />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="account-created">Account Created</label>
                      <Input id="account-created" value={user?.created_at ? formatDate(user.created_at) : '—'} readOnly />
                    </div>
                  </div>
                </div>
              </Section>
            )}

            {/* Profile info card */}
            {!isAccountOnly && (
            <Section title="Profile Information" icon="fa-user" iconBg="var(--color-primary-light)" iconColor="var(--color-primary)">
              {loading ? (
                <div style={{ padding: '32px 0', textAlign: 'center' }}>
                  <div className="spinner" style={{ margin: '0 auto' }} />
                </div>
              ) : loadError ? (
                <LoadError compact message={loadError} onRetry={refetch} />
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
                    <label className="form-label" htmlFor="profile-highest-degree">Highest Degree</label>
                    <select
                      id="profile-highest-degree"
                      className="form-input"
                      value={profile.highest_degree}
                      onChange={e => setProfile(p => ({ ...p, highest_degree: e.target.value }))}
                      aria-describedby="profile-highest-degree-hint"
                    >
                      <option value="">Select degree…</option>
                      {profile.highest_degree && !HIGHEST_DEGREES.includes(profile.highest_degree) && (
                        <option value={profile.highest_degree} disabled>{profile.highest_degree}</option>
                      )}
                      {HIGHEST_DEGREES.map(degree => <option key={degree} value={degree}>{degree}</option>)}
                    </select>
                    <p id="profile-highest-degree-hint" className="form-hint">Select your highest completed degree. This is shown on your faculty profile.</p>
                  </div>

                  <div className="form-group" style={{ marginBottom: 'var(--space-5)' }}>
                    <label className="form-label" htmlFor="profile-campus">School/Campus</label>
                    <input id="profile-campus" className="form-input" value={instr?.campus || ''} readOnly />
                    <p className="form-hint">Managed by an administrator.</p>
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
            )}
          </>)}

          {/* ── SECURITY TAB ── */}
          {activeTab === 'security' && (
            <Section title="Change Password" icon="fa-lock" iconBg="rgba(234,88,12,0.1)" iconColor="#EA580C">
              <form onSubmit={handlePasswordSave}>
                <div className="form-group">
                  <label className="form-label" htmlFor="settings-current-password">Current Password <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <PasswordInput id="settings-current-password" value={pwForm.current_password} onChange={updPw('current_password')} placeholder="Enter current password" autoComplete="current-password" />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="settings-new-password">New Password <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                    <PasswordInput id="settings-new-password" value={pwForm.new_password} onChange={updPw('new_password')} placeholder="Create a new password" autoComplete="new-password" />
                    <PasswordRequirements password={pwForm.new_password} />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="settings-confirm-password">Confirm New Password <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                    <PasswordInput id="settings-confirm-password" value={pwForm.new_password_confirm} onChange={updPw('new_password_confirm')} placeholder="Repeat new password" autoComplete="new-password" />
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
