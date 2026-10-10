import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../ui/Toast.jsx';
import Modal from '../ui/Modal.jsx';
import { proposalsApi } from '../../api/proposalsApi.js';

/**
 * 5 Downstream Translational Pathways for Complete Papers
 */
const PATHWAYS = [
  {
    key: 'publication',
    label: 'Publish Study',
    sublabel: 'Submit journal article, book chapter, or indexed paper',
    icon: 'fa-book-open',
    color: '#059669',
    bg: 'rgba(16, 185, 129, 0.1)',
    border: 'rgba(16, 185, 129, 0.25)',
    route: (p) => `/publications?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    hasRecord: (p) => Boolean(p.has_publication || p.is_published_study),
    badgeText: 'Published',
  },
  {
    key: 'tech_transfer',
    label: 'Technology Transfer',
    sublabel: 'Document IP filing, patent, licensing & tech adoption',
    icon: 'fa-lightbulb',
    color: '#7c3aed',
    bg: 'rgba(139, 92, 246, 0.1)',
    border: 'rgba(139, 92, 246, 0.25)',
    route: (p) => `/tech-transfer?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    hasRecord: (p) => Boolean(p.has_tech_transfer || p.tech_transfer_potential),
    badgeText: 'Transferred',
  },
  {
    key: 'commercialization',
    label: 'Commercialize Output',
    sublabel: 'Register product launch, spinoff, or market sales',
    icon: 'fa-store',
    color: '#d97706',
    bg: 'rgba(245, 158, 11, 0.1)',
    border: 'rgba(245, 158, 11, 0.25)',
    route: (p) => `/commercialization?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    hasRecord: (p) => Boolean(p.has_commercialization || p.commercialization_potential),
    badgeText: 'Commercialized',
  },
  {
    key: 'policy',
    label: 'Policy Brief / Utilization',
    sublabel: 'Record policy adoption by LGU, agency, or institution',
    icon: 'fa-gavel',
    color: '#2563eb',
    bg: 'rgba(59, 130, 246, 0.1)',
    border: 'rgba(59, 130, 246, 0.25)',
    route: (p) => `/policies?new=1&title=${encodeURIComponent(p.title || '')}`,
    hasRecord: (p) => Boolean(p.has_policy),
    badgeText: 'Policy Utilized',
  },
  {
    key: 'presentation',
    label: 'Conference Presentation',
    sublabel: 'Log presentation, acceptance letter, and certificate',
    icon: 'fa-microphone',
    color: '#4f46e5',
    bg: 'rgba(79, 70, 229, 0.1)',
    border: 'rgba(79, 70, 229, 0.25)',
    route: (p) => `/presentations?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    hasRecord: () => false,
    badgeText: 'Presented',
  },
];

export default function FuturePlansActionMenu({ proposal, onUpdated, canEdit = true }) {
  const navigate = useNavigate();
  let toast;
  try {
    toast = useToast();
  } catch {
    toast = { success: () => {}, error: () => {} };
  }
  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  // Status flags state for modal quick-marking
  const [flags, setFlags] = useState({
    is_published_study: Boolean(proposal.is_published_study || proposal.has_publication),
    tech_transfer_potential: Boolean(proposal.tech_transfer_potential || proposal.has_tech_transfer),
    commercialization_potential: Boolean(proposal.commercialization_potential || proposal.has_commercialization),
  });
  const [savingFlags, setSavingFlags] = useState(false);

  useEffect(() => {
    setFlags({
      is_published_study: Boolean(proposal.is_published_study || proposal.has_publication),
      tech_transfer_potential: Boolean(proposal.tech_transfer_potential || proposal.has_tech_transfer),
      commercialization_potential: Boolean(proposal.commercialization_potential || proposal.has_commercialization),
    });
  }, [proposal]);

  // Position menu intelligently relative to trigger button
  const toggleMenu = (e) => {
    e.stopPropagation();
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      const menuHeight = 390;
      const spaceBelow = window.innerHeight - rect.bottom;
      let top = rect.bottom + 6;
      if (spaceBelow < menuHeight && rect.top > menuHeight) {
        // Flip upwards if there's more room above
        top = Math.max(10, rect.top - menuHeight - 6);
      } else if (top + menuHeight > window.innerHeight) {
        // Clamp within viewport
        top = Math.max(10, window.innerHeight - menuHeight - 16);
      }
      setMenuPos({
        top,
        right: Math.max(16, window.innerWidth - rect.right),
      });
    }
    setOpen(prev => !prev);
  };

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target) &&
        buttonRef.current && !buttonRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleNavigate = (pathway) => {
    setOpen(false);
    navigate(pathway.route(proposal));
  };

  const handleSaveFlags = async (e) => {
    e.preventDefault();
    setSavingFlags(true);
    try {
      await proposalsApi.updateFlags(proposal.id, {
        is_published_study: flags.is_published_study ? 1 : 0,
        tech_transfer_potential: flags.tech_transfer_potential ? 1 : 0,
        commercialization_potential: flags.commercialization_potential ? 1 : 0,
      });
      toast.success('Pathway indicators updated successfully.');
      setModalOpen(false);
      onUpdated?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update pathway indicators.');
    } finally {
      setSavingFlags(false);
    }
  };

  return (
    <>
      <div style={{ position: 'relative', display: 'inline-block' }}>
        <button
          ref={buttonRef}
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={toggleMenu}
          aria-haspopup="true"
          aria-expanded={open}
          title="Post-research downstream pathways & future plans"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 9px',
            fontSize: '0.75rem',
            fontWeight: 600,
            background: 'rgba(139, 92, 246, 0.08)',
            color: '#7c3aed',
            border: '1px solid rgba(139, 92, 246, 0.3)',
            borderRadius: 'var(--radius-sm, 6px)',
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <i className="fas fa-diagram-project" style={{ fontSize: '0.72rem' }} />
          <span>Future Plans</span>
          <i className="fas fa-chevron-down" style={{ fontSize: '0.62rem', opacity: 0.7 }} />
        </button>
      </div>

      {/* Floating Action Menu */}
      {open && (
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: menuPos.top,
            right: menuPos.right,
            zIndex: 1050,
            width: 310,
            maxHeight: 'min(480px, calc(100vh - 24px))',
            overflowY: 'auto',
            background: '#ffffff',
            borderRadius: 8,
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
            border: '1px solid var(--border-color, #e2e8f0)',
            padding: '8px 0',
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
          {/* Header */}
          <div style={{ padding: '8px 14px 6px', borderBottom: '1px solid var(--border-color-subtle, #f1f5f9)' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Translate Complete Paper
            </div>
            <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>
              Post-Research Pathways
            </div>
          </div>

          {/* 5 Pathways */}
          <div style={{ padding: '4px 0' }}>
            {PATHWAYS.map(p => {
              const active = p.hasRecord(proposal);
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => handleNavigate(p)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    width: '100%',
                    padding: '8px 14px',
                    background: 'transparent',
                    border: 'none',
                    textAlign: 'left',
                    cursor: 'pointer',
                    transition: 'background 0.12s ease',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-card-hover, #f8fafc)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                >
                  <div style={{
                    width: 28, height: 28, borderRadius: 6,
                    background: p.bg, color: p.color,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0, marginTop: 2,
                  }}>
                    <i className={`fas ${p.icon}`} style={{ fontSize: '0.78rem' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {p.label}
                      </span>
                      {active && (
                        <span style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: 4,
                          background: p.bg,
                          color: p.color,
                          whiteSpace: 'nowrap',
                        }}>
                          {p.badgeText}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.3, marginTop: 1 }}>
                      {p.sublabel}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Divider */}
          <div style={{ height: 1, background: 'var(--border-color-subtle, #f1f5f9)', margin: '4px 0' }} />

          {/* Organize & Mark Status in Modal */}
          <button
            type="button"
            onClick={() => { setOpen(false); setModalOpen(true); }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              width: '100%',
              padding: '8px 14px',
              background: 'transparent',
              border: 'none',
              textAlign: 'left',
              cursor: 'pointer',
              color: 'var(--color-primary)',
              fontSize: '0.8125rem',
              fontWeight: 600,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-card-hover, #f8fafc)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <i className="fas fa-sliders" style={{ fontSize: '0.78rem' }} />
            <span>Manage Pathway Hub & Status Tags...</span>
          </button>
        </div>
      )}

      {/* Comprehensive Post-Research Pathways Modal */}
      {modalOpen && (
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Post-Research Pathways & Future Plans"
          size="lg"
          footer={(
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, width: '100%' }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setModalOpen(false)}
              >
                Close
              </button>
            </div>
          )}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Proposal Overview */}
            <div style={{
              background: 'var(--bg-card-hover, #f8fafc)',
              border: '1px solid var(--border-color-subtle, #e2e8f0)',
              borderRadius: 8,
              padding: 16,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span style={{
                  padding: '2px 8px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 700,
                  background: 'rgba(139, 92, 246, 0.12)', color: '#7c3aed'
                }}>
                  <i className="fas fa-file-circle-check" style={{ marginRight: 4 }} /> Complete Paper
                </span>
                {proposal.reference_code && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                    {proposal.reference_code}
                  </span>
                )}
              </div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, lineHeight: 1.4 }}>
                {proposal.title}
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '6px 0 0' }}>
                Translate this research into verified publications, technology transfers, market commercialization, policy briefs, and conference presentations.
              </p>
            </div>

            {/* Quick Pathway Status Indicators Form */}
            {canEdit && (
              <div style={{
                border: '1px solid var(--border-color-subtle, #e2e8f0)',
                borderRadius: 8,
                padding: 16,
                background: '#ffffff',
              }}>
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                  <i className="fas fa-tags" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
                  Quick Pathway Status Tags
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 14px' }}>
                  Mark the current translational achievements or readiness potential directly on this complete paper:
                </p>

                <form onSubmit={handleSaveFlags}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
                    {/* Published study toggle */}
                    <label style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 12px', borderRadius: 6,
                      border: flags.is_published_study ? '1.5px solid #059669' : '1px solid var(--border-color, #e2e8f0)',
                      background: flags.is_published_study ? 'rgba(16, 185, 129, 0.06)' : '#ffffff',
                      cursor: 'pointer', transition: 'all 0.15s ease',
                    }}>
                      <input
                        type="checkbox"
                        checked={flags.is_published_study}
                        onChange={(e) => setFlags(f => ({ ...f, is_published_study: e.target.checked }))}
                        style={{ accentColor: '#059669', width: 16, height: 16 }}
                      />
                      <div>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: flags.is_published_study ? '#059669' : 'var(--text-primary)' }}>
                          Published Study
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          Appears in scientific journal/book
                        </div>
                      </div>
                    </label>

                    {/* Tech transfer potential toggle */}
                    <label style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 12px', borderRadius: 6,
                      border: flags.tech_transfer_potential ? '1.5px solid #7c3aed' : '1px solid var(--border-color, #e2e8f0)',
                      background: flags.tech_transfer_potential ? 'rgba(139, 92, 246, 0.06)' : '#ffffff',
                      cursor: 'pointer', transition: 'all 0.15s ease',
                    }}>
                      <input
                        type="checkbox"
                        checked={flags.tech_transfer_potential}
                        onChange={(e) => setFlags(f => ({ ...f, tech_transfer_potential: e.target.checked }))}
                        style={{ accentColor: '#7c3aed', width: 16, height: 16 }}
                      />
                      <div>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: flags.tech_transfer_potential ? '#7c3aed' : 'var(--text-primary)' }}>
                          Technology Transferred
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          IP / Tech adoption candidate
                        </div>
                      </div>
                    </label>

                    {/* Commercialization toggle */}
                    <label style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '10px 12px', borderRadius: 6,
                      border: flags.commercialization_potential ? '1.5px solid #d97706' : '1px solid var(--border-color, #e2e8f0)',
                      background: flags.commercialization_potential ? 'rgba(245, 158, 11, 0.06)' : '#ffffff',
                      cursor: 'pointer', transition: 'all 0.15s ease',
                    }}>
                      <input
                        type="checkbox"
                        checked={flags.commercialization_potential}
                        onChange={(e) => setFlags(f => ({ ...f, commercialization_potential: e.target.checked }))}
                        style={{ accentColor: '#d97706', width: 16, height: 16 }}
                      />
                      <div>
                        <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: flags.commercialization_potential ? '#d97706' : 'var(--text-primary)' }}>
                          Commercialized
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          Market-ready / Spinoff product
                        </div>
                      </div>
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="btn btn--primary btn--sm"
                    disabled={savingFlags}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    {savingFlags ? <span className="spinner spinner--sm" /> : <i className="fas fa-check" />}
                    <span>Save Pathway Tags</span>
                  </button>
                </form>
              </div>
            )}

            {/* Official Downstream Records */}
            <div>
              <div style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                <i className="fas fa-rocket" style={{ marginRight: 6, color: '#7c3aed' }} />
                Register Official Downstream Records
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
                Create official submissions linked to this complete paper in the institutional registry:
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {PATHWAYS.map(p => {
                  const active = p.hasRecord(proposal);
                  return (
                    <div
                      key={p.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        borderRadius: 8,
                        border: '1px solid var(--border-color-subtle, #e2e8f0)',
                        background: '#ffffff',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <div style={{
                          width: 36, height: 36, borderRadius: 8,
                          background: p.bg, color: p.color,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          flexShrink: 0,
                        }}>
                          <i className={`fas ${p.icon}`} style={{ fontSize: '1rem' }} />
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {p.label}
                            </span>
                            {active && (
                              <span style={{
                                fontSize: '0.68rem', fontWeight: 700, padding: '1px 6px',
                                borderRadius: 4, background: p.bg, color: p.color,
                              }}>
                                ✓ {p.badgeText}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                            {p.sublabel}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => { setModalOpen(false); navigate(p.route(proposal)); }}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 6,
                          whiteSpace: 'nowrap', flexShrink: 0,
                          fontSize: '0.78rem',
                        }}
                      >
                        <i className="fas fa-plus" />
                        <span>Add {p.label.split(' ')[0]}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
