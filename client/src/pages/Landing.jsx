import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import '../styles/Landing.css';

export default function Landing() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Philippine Standard Time live clock
  const [pstTime, setPstTime] = useState('');
  const [activeFaq, setActiveFaq] = useState(null);
  const [selectedStage, setSelectedStage] = useState(0);
  const [downloadToast, setDownloadToast] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const updateTime = () => {
      try {
        const now = new Date();
        const formatted = new Intl.DateTimeFormat('en-PH', {
          timeZone: 'Asia/Manila',
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(now);
        setPstTime(formatted);
      } catch {
        setPstTime(new Date().toLocaleString());
      }
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleFaq = (idx) => {
    setActiveFaq(activeFaq === idx ? null : idx);
  };

  // Realistic template downloader
  const handleDownload = (formCode, formName, fileName) => {
    const content = `================================================================================
REPUBLIC OF THE PHILIPPINES
EASTERN VISAYAS STATE UNIVERSITY
Office of the Vice President for Research, Development, and Extension
RESEARCH MANAGEMENT AND EVALUATION OFFICE (RMEO)
Tacloban City, Leyte, Philippines
================================================================================

OFFICIAL FORM: ${formCode}
TITLE: ${formName}
DATE GENERATED: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
SYSTEM: EVSU RMEIMS (Research Monitoring & Evaluation Information Management System)

--------------------------------------------------------------------------------
GENERAL INSTRUCTIONS:
1. Complete all required fields in this official university template.
2. Ensure signatures from the Lead Proponent, College Research Coordinator, 
   and College Dean are affixed prior to portal upload.
3. Submit the completed and signed file in PDF or Word format via your RMEIMS
   faculty dashboard at http://localhost:5173/dashboard.
--------------------------------------------------------------------------------

[SECTION 1: PROPONENT PROFILE]
• Lead Proponent: ____________________________________________________
• Academic Rank: [ ] Instructor  [ ] Asst. Prof  [ ] Assoc. Prof  [ ] Professor
• College / Department: _____________________________________________
• EVSU Campus: [ ] Main (Tacloban)  [ ] Tanauan  [ ] Ormoc  [ ] Carigara  [ ] Burauen  [ ] Dulag
• Official EVSU Email: _____________________________________________

[SECTION 2: RESEARCH DETAILS]
• Proposed Project Title: ___________________________________________
• Priority Agenda Cluster: _________________________________________
• Targeted UN Sustainable Development Goals (SDGs): _________________
• Proposed Implementation Period (Months): __________________________
• Total Requested Grant Budget (PHP): _______________________________

[SECTION 3: ENDORSEMENTS]
Certified correct and endorsed for institutional review:

_________________________________         _________________________________
College Research Coordinator               Dean / Campus Director
Date: ___________________________         Date: ___________________________
================================================================================
`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setDownloadToast(`Downloaded ${formCode}: ${fileName}`);
    setTimeout(() => {
      setDownloadToast(null);
    }, 4000);
  };

  const researchStages = [
    {
      step: '01',
      title: 'Call for Proposals',
      icon: 'fa-bullhorn',
      desc: 'Annual & quarterly institutional call release with designated agenda themes and budget ceilings.',
      governingBody: 'Research Management & Evaluation Office (RMEO)',
      timeline: '30 Calendar Days window',
      formRequired: 'Form R-01 (Capsule Proposal), Form R-02 (Line-Item Budget)',
      details: 'University-wide circular issued by the OVPRDE outlining thematic funding priorities aligned with EVSU URDEA and DOST-HNRDA.',
    },
    {
      step: '02',
      title: 'College & In-House Review',
      icon: 'fa-users-rectangle',
      desc: 'Multidisciplinary peer review evaluated through standardized criteria rubric scorecards.',
      governingBody: 'Institutional Technical Review Panel (TRP)',
      timeline: '15 Working Days evaluation cycle',
      formRequired: 'TRP Rubric Form 2-A, Panel Evaluation Sheet',
      details: 'Evaluated before academic panels across technical, pedagogical, agricultural, and socio-economic clusters for scientific rigor.',
    },
    {
      step: '03',
      title: 'Ethics Board Clearance',
      icon: 'fa-scale-balanced',
      desc: 'Independent Research Ethics Committee (REC) protocol review ensuring PHREB standard compliance.',
      governingBody: 'EVSU Research Ethics Committee (REC)',
      timeline: '10–20 Working Days protocol review',
      formRequired: 'Form E-01 (REC Application), Informed Consent Protocols',
      details: 'Mandatory evaluation for research protocols involving human participants, vulnerable populations, indigenous data, or biosafety.',
    },
    {
      step: '04',
      title: 'Implementation & M&E',
      icon: 'fa-chart-line',
      desc: 'Quarterly milestone tracking, deliverable verification, and phased line-item fund liquidation.',
      governingBody: 'RMEO M&E Section & University Accounting',
      timeline: '6 to 12 Months execution',
      formRequired: 'Form M-01 (Accomplishment Report), Official Receipts (OR)',
      details: 'Researchers submit progress reports, receipts, and deliverables against approved Work and Financial Plans for COA audit compliance.',
    },
    {
      step: '05',
      title: 'Final Defense & Publication',
      icon: 'fa-book-bookmark',
      desc: 'Terminal manuscript presentation, conference dissemination, and refereed Scopus/WoS publishing.',
      governingBody: 'OVPRDE & Refereed Academic Journals',
      timeline: 'Within 60 days post-completion',
      formRequired: 'Form D-01 (Publication Subsidy), Terminal Manuscript',
      details: 'Approved completed papers earn faculty NBC 461 / SUC Leveling points and contribute directly to institutional research rankings.',
    },
    {
      step: '06',
      title: 'IP Filing & Tech Transfer',
      icon: 'fa-award',
      desc: 'Patent drafting, utility model registration, and community extension technology transfer.',
      governingBody: 'Innovation and Technology Support Office (ITSO)',
      timeline: 'Post-terminal review',
      formRequired: 'ITSO Disclosure Form, IPOPHL Application Dossier',
      details: 'Translating laboratory innovations into community livelihood, MSME adoption, and intellectual property protection across Region VIII.',
    },
  ];

  const officialForms = [
    {
      code: 'Form R-01',
      title: 'Capsule Research Proposal Template',
      format: 'DOCX / 142 KB',
      category: 'Proposal Stage',
      fileName: 'Form_R01_Capsule_Proposal_EVSU_RMEO.docx',
      desc: 'Standard template for initial project conceptualization, background, objectives, and methodology.',
    },
    {
      code: 'Form R-02',
      title: 'Line-Item Budget (LIB) Financial Worksheet',
      format: 'XLSX / 88 KB',
      category: 'Budgeting',
      fileName: 'Form_R02_Line_Item_Budget_Worksheet.xlsx',
      desc: 'Itemized expenditure breakdown across PS (Personnel Services), MOOE, and CO (Capital Outlay).',
    },
    {
      code: 'Form E-01',
      title: 'REC Ethics Clearance & Protocol Dossier',
      format: 'DOCX / 210 KB',
      category: 'Ethics Clearance',
      fileName: 'Form_E01_REC_Ethics_Clearance_Protocol.docx',
      desc: 'Mandatory protocol application form for PHREB Level I and II compliance verification.',
    },
    {
      code: 'Form M-01',
      title: 'Semi-Annual Accomplishment & Progress Report',
      format: 'DOCX / 115 KB',
      category: 'M&E Monitoring',
      fileName: 'Form_M01_Progress_Accomplishment_Report.docx',
      desc: 'Milestone completion summary, percentage accomplishment, and liquidations for tranche release.',
    },
    {
      code: 'Form D-01',
      title: 'Research Dissemination & Publication Subsidy',
      format: 'DOCX / 95 KB',
      category: 'Dissemination',
      fileName: 'Form_D01_Dissemination_Subsidy_Application.docx',
      desc: 'Incentive and financial grant request for presentations in national/international conferences.',
    },
  ];

  const agendaClusters = [
    {
      num: 'CLUSTER 01',
      title: 'Engineering, Emerging Tech & Smart Systems',
      desc: 'Applied computing, automation, renewable energy systems, infrastructure durability, and smart city applications tailored for Eastern Visayas.',
      sdgs: ['SDG 7: Clean Energy', 'SDG 9: Industry & Innovation', 'SDG 11: Sustainable Cities'],
    },
    {
      num: 'CLUSTER 02',
      title: 'Agriculture, Aquatic Resources & Food Security',
      desc: 'Modern post-harvest technologies, sustainable fisheries, coastal aquaculture, soil fertility management, and regional food supply resilience.',
      sdgs: ['SDG 2: Zero Hunger', 'SDG 12: Responsible Consumption', 'SDG 14: Life Below Water'],
    },
    {
      num: 'CLUSTER 03',
      title: 'Climate Resilience & Disaster Risk Reduction',
      desc: 'Typhoon preparedness, geospatial hazard modeling, mangrove ecosystem conservation, and community-level disaster vulnerability reduction.',
      sdgs: ['SDG 11: Resilient Communities', 'SDG 13: Climate Action', 'SDG 15: Life on Land'],
    },
    {
      num: 'CLUSTER 04',
      title: 'Higher Education Pedagogy & TVET Studies',
      desc: 'Outcomes-based education methodologies, technical-vocational skills competency, digital pedagogy assessment, and faculty development paradigms.',
      sdgs: ['SDG 4: Quality Education', 'SDG 8: Decent Work', 'SDG 10: Reduced Inequalities'],
    },
    {
      num: 'CLUSTER 05',
      title: 'Socio-Economic Development & Livelihood',
      desc: 'MSME incubation, cooperative governance, supply chain optimization, indigenous heritage preservation, and rural poverty alleviation.',
      sdgs: ['SDG 1: No Poverty', 'SDG 8: Economic Growth', 'SDG 16: Strong Institutions'],
    },
    {
      num: 'CLUSTER 06',
      title: 'Public Health, Nutrition & Community Welfare',
      desc: 'Community health surveillance, maternal and child nutrition programs, public sanitation systems, and workplace occupational safety.',
      sdgs: ['SDG 3: Good Health', 'SDG 6: Clean Water', 'SDG 17: Partnerships'],
    },
  ];

  const campuses = [
    {
      name: 'Main Campus (Tacloban City)',
      loc: 'Salazar St., Tacloban City, 6500 Leyte',
      coordinator: 'RMEO Central Directorate',
      email: 'rmeo.main@evsu.edu.ph',
    },
    {
      name: 'Tanauan Campus',
      loc: 'Tanauan, Leyte',
      coordinator: 'Campus Research Unit',
      email: 'research.tanauan@evsu.edu.ph',
    },
    {
      name: 'Ormoc City Campus',
      loc: 'Ormoc City, 6541 Leyte',
      coordinator: 'Western Leyte Research Desk',
      email: 'research.ormoc@evsu.edu.ph',
    },
    {
      name: 'Carigara Campus',
      loc: 'Carigara, 6529 Leyte',
      coordinator: 'Fisheries & Tech Research Desk',
      email: 'research.carigara@evsu.edu.ph',
    },
    {
      name: 'Burauen Campus',
      loc: 'Burauen, 6516 Leyte',
      coordinator: 'Agro-Industrial Research Desk',
      email: 'research.burauen@evsu.edu.ph',
    },
    {
      name: 'Dulag Campus',
      loc: 'Dulag, 6505 Leyte',
      coordinator: 'Coastal Development Research Desk',
      email: 'research.dulag@evsu.edu.ph',
    },
  ];

  const faqs = [
    {
      q: 'Who is eligible to submit research proposals through RMEIMS?',
      a: 'All regular and contractual EVSU faculty members holding an active university account may submit proposals during open Call for Proposals windows. Co-investigators may include instructors, department staff, and designated student researchers.',
    },
    {
      q: 'How does RMEIMS track faculty academic rank compliance (NBC 461 / SUC Leveling)?',
      a: 'The system embeds institutional deliverable thresholds per academic rank (Instructor, Assistant Professor, Associate Professor, and Professor). Faculty dashboards automatically tally completed, published, and ongoing proposals against rank-specific research targets.',
    },
    {
      q: 'Is Research Ethics Committee (REC) clearance required prior to project funding?',
      a: 'Yes. Any study involving human participants, personal identifiable data, vulnerable groups, biosafety elements, or indigenous communities must secure an REC Certificate of Approval via the integrated Ethics module.',
    },
    {
      q: 'How are budgets and disbursements monitored for audit compliance?',
      a: 'The Budget & Liquidation module tracks approved grants across specific line items (PS, MOOE, CO). Researchers upload proofs of purchase and official receipts for coordinator and University Accounting verification prior to succeeding tranche releases.',
    },
    {
      q: 'Can faculty researchers apply for research dissemination and publication subsidies?',
      a: 'Yes. Upon manuscript completion and acceptance by an accredited, refereed, or Scopus/WoS indexed journal, faculty may apply for dissemination incentives using Form D-01 through their portal dashboard.',
    },
  ];

  return (
    <div className="evsu-portal">
      {/* ── 1. Official Government Topbar ── */}
      <div className="evsu-gov-bar">
        <div className="evsu-gov-bar__container">
          <div className="evsu-gov-bar__left">
            <span>Republic of the Philippines</span>
            <span style={{ color: '#4b5563' }}>•</span>
            <span>Eastern Visayas State University</span>
            <span style={{ color: '#4b5563' }}>•</span>
            <a
              href="https://www.evsu.edu.ph"
              target="_blank"
              rel="noreferrer"
              className="evsu-gov-bar__link"
            >
              Transparency Seal
            </a>
          </div>
          <div className="evsu-gov-bar__right">
            <div className="evsu-gov-bar__pst">
              <i className="far fa-clock" />
              <span>Philippine Standard Time:</span>
              <strong>{pstTime || 'Loading PST...'}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Primary University Masthead / Header ── */}
      <header className="evsu-masthead" id="top">
        <div className="evsu-masthead__container">
          <Link to="/landing" className="evsu-masthead__brand">
            <div className="evsu-masthead__seals">
              <img src="/evsu-logo.png" alt="EVSU Seal" className="evsu-masthead__seal" />
              <div className="evsu-masthead__divider" />
              <img src="/rmeims-logo3.png" alt="RMEIMS Seal" className="evsu-masthead__seal" />
            </div>
            <div className="evsu-masthead__titles">
              <span className="evsu-masthead__univ">EASTERN VISAYAS STATE UNIVERSITY</span>
              <span className="evsu-masthead__office">
                Office of the Vice President for Research, Development, and Extension
              </span>
              <span className="evsu-masthead__system">
                Research Monitoring &amp; Evaluation Information Management System (RMEIMS)
              </span>
            </div>
          </Link>

          <nav>
            <ul className="evsu-nav__list">
              <li><a href="#about" className="evsu-nav__link">About</a></li>
              <li><a href="#call" className="evsu-nav__link">Call for Proposals</a></li>
              <li><a href="#toolkit" className="evsu-nav__link">Forms &amp; Toolkit</a></li>
              <li><a href="#agenda" className="evsu-nav__link">Research Agenda</a></li>
              <li><a href="#lifecycle" className="evsu-nav__link">Lifecycle</a></li>
              <li><a href="#campuses" className="evsu-nav__link">Campuses</a></li>
              <li><a href="#faq" className="evsu-nav__link">Inquiries</a></li>
            </ul>
          </nav>

          <div className="evsu-masthead__actions">
            {user ? (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="evsu-nav__auth-btn"
                id="portal-dashboard-btn"
              >
                <i className="fas fa-th-large" /> <span>Dashboard</span>
              </button>
            ) : (
              <Link
                to="/login"
                className="evsu-nav__auth-btn evsu-nav__auth-btn--gold"
                id="portal-get-started-btn"
              >
                <i className="fas fa-arrow-right" />
                <span>Get Started</span>
              </Link>
            )}

            <button
              type="button"
              className="evsu-mobile-menu-btn"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <i className={`fas ${mobileMenuOpen ? 'fa-xmark' : 'fa-bars'}`} />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileMenuOpen && (
          <nav className="evsu-mobile-nav" aria-label="Mobile Navigation">
            <ul className="evsu-mobile-nav__list">
              <li><a href="#about" className="evsu-mobile-nav__link" onClick={() => setMobileMenuOpen(false)}>About</a></li>
              <li><a href="#call" className="evsu-mobile-nav__link" onClick={() => setMobileMenuOpen(false)}>Call for Proposals</a></li>
              <li><a href="#toolkit" className="evsu-mobile-nav__link" onClick={() => setMobileMenuOpen(false)}>Forms &amp; Toolkit</a></li>
              <li><a href="#agenda" className="evsu-mobile-nav__link" onClick={() => setMobileMenuOpen(false)}>Research Agenda</a></li>
              <li><a href="#lifecycle" className="evsu-mobile-nav__link" onClick={() => setMobileMenuOpen(false)}>Lifecycle</a></li>
              <li><a href="#campuses" className="evsu-mobile-nav__link" onClick={() => setMobileMenuOpen(false)}>Campuses</a></li>
              <li><a href="#faq" className="evsu-mobile-nav__link" onClick={() => setMobileMenuOpen(false)}>Inquiries</a></li>
            </ul>
          </nav>
        )}
      </header>

      {/* ── 3. Academic Hero Banner & Official Memorandum ── */}
      <section className="evsu-hero" id="about">
        <div className="evsu-hero__container">
          <div>
            <div className="evsu-hero__tag">
              <i className="fas fa-landmark" />
              <span>Official Institutional Portal — OVPRDE / RMEO</span>
            </div>

            <h1 className="evsu-hero__headline">
              Advancing Regional Innovation, <br />
              <span>Technology &amp; Community Impact</span>
            </h1>

            <p className="evsu-hero__subheadline">
              The official centralized research administration portal of Eastern Visayas State University.
              Streamlining faculty research grant submissions, peer evaluation, ethics board compliance,
              and line-item budget liquidation across all six university campuses.
            </p>

            <div className="evsu-hero__actions">
              <Link
                to={user ? '/dashboard' : '/login'}
                className="evsu-btn-cta evsu-btn-cta--gold"
                id="hero-get-started-btn"
              >
                <i className="fas fa-rocket" /> Get Started
              </Link>
              <a
                href="#toolkit"
                className="evsu-btn-cta evsu-btn-cta--outline"
                id="hero-toolkit-btn"
              >
                <i className="fas fa-file-arrow-down" /> Download Research Forms
              </a>
            </div>
          </div>

          {/* Official Memorandum Call Card */}
          <div className="evsu-memo-card" id="call">
            <div className="evsu-memo-card__header">
              <div className="evsu-memo-card__label">
                <i className="fas fa-bullhorn" />
                <span>Call for Proposals</span>
              </div>
              <span className="evsu-memo-card__ref">MEMO-ORD-2026-08</span>
            </div>

            <h2 className="evsu-memo-card__title">
              2026 In-House Review &amp; R&amp;D Submissions
            </h2>

            <p className="evsu-memo-card__body">
              Faculty researchers across all colleges and satellite campuses are formally invited
              to submit multidisciplinary research proposals aligned with the EVSU URDEA agenda
              and DOST-HNRDA regional priorities.
            </p>

            <div className="evsu-memo-card__details">
              <div className="evsu-memo-card__row">
                <span className="evsu-memo-card__key">Submission Cut-off:</span>
                <span className="evsu-memo-card__val" style={{ color: '#b91c1c' }}>October 31, 2026</span>
              </div>
              <div className="evsu-memo-card__row">
                <span className="evsu-memo-card__key">Target Proponents:</span>
                <span className="evsu-memo-card__val">Regular / Contractual Faculty</span>
              </div>
              <div className="evsu-memo-card__row">
                <span className="evsu-memo-card__key">Ethics Protocol Review:</span>
                <span className="evsu-memo-card__val">Required for Human/Bio Subjects</span>
              </div>
              <div className="evsu-memo-card__row">
                <span className="evsu-memo-card__key">Evaluation Period:</span>
                <span className="evsu-memo-card__val">November 15–20, 2026</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate(user ? '/research/call' : '/login')}
              className="evsu-memo-card__btn"
              style={{ width: '100%', border: 'none', cursor: 'pointer' }}
            >
              <i className="fas fa-paper-plane" /> {user ? 'View Call Guidelines & Submit' : 'Sign In to Submit Proposal'}
            </button>
          </div>
        </div>
      </section>

      {/* ── 4. Notice Ticker / Administrative Advisory ── */}
      <div className="evsu-advisory-bar">
        <div className="evsu-advisory-bar__container">
          <span className="evsu-advisory-bar__tag">
            <i className="fas fa-bell" /> ADVISORY
          </span>
          <div>
            <strong>Notice to All Faculty Proponents:</strong> All pending financial liquidations from 2025
            grants must be submitted and verified by the University Accounting Office before initiating new
            project submissions for the 2026 cycle. Technical Review Panel schedules will be posted on November 5, 2026.
          </div>
        </div>
      </div>

      {/* ── Main Academic Content Wrapper ── */}
      <main className="evsu-content-wrap">
        {/* ── 5. Official Reporting Metrics Strip ── */}
        <section className="evsu-metrics-grid" aria-label="Institutional Metrics">
          <div className="evsu-metric-box">
            <div className="evsu-metric-box__icon">
              <i className="fas fa-building-columns" />
            </div>
            <div>
              <div className="evsu-metric-box__num">6 Campuses</div>
              <div className="evsu-metric-box__label">Unified Multi-Campus Network</div>
            </div>
          </div>

          <div className="evsu-metric-box">
            <div className="evsu-metric-box__icon">
              <i className="fas fa-globe" />
            </div>
            <div>
              <div className="evsu-metric-box__num">17 SDGs</div>
              <div className="evsu-metric-box__label">UN Development Goals Cataloged</div>
            </div>
          </div>

          <div className="evsu-metric-box">
            <div className="evsu-metric-box__icon">
              <i className="fas fa-award" />
            </div>
            <div>
              <div className="evsu-metric-box__num">NBC 461</div>
              <div className="evsu-metric-box__label">Automated Research Compliance</div>
            </div>
          </div>

          <div className="evsu-metric-box">
            <div className="evsu-metric-box__icon">
              <i className="fas fa-receipt" />
            </div>
            <div>
              <div className="evsu-metric-box__num">100% Audit</div>
              <div className="evsu-metric-box__label">Line-Item Tranche Liquidation</div>
            </div>
          </div>
        </section>

        {/* ── 6. Downloadable Forms & Researcher Toolkit ── */}
        <section id="toolkit" style={{ scrollMarginTop: '6rem' }}>
          <div className="evsu-section-title">
            <h2>Downloadable Research Forms &amp; Official Toolkit</h2>
            <p>
              Standardized university templates required for proposal conceptualization, line-item budgeting,
              ethics board evaluation, and semi-annual accomplishment reports.
            </p>
          </div>

          <div className="evsu-toolkit-grid">
            <div className="evsu-table-card">
              <div className="evsu-table-card__header">
                <div className="evsu-table-card__title">
                  <i className="fas fa-folder-open" style={{ color: '#7c1a22' }} />
                  <span>Prescribed RMEO Submission Documents</span>
                </div>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Updated Academic Year 2026
                </span>
              </div>

              <div className="evsu-table-responsive">
                <table className="evsu-forms-table">
                  <thead>
                    <tr>
                      <th style={{ width: '15%' }}>Form Code</th>
                      <th style={{ width: '50%' }}>Document Title &amp; Description</th>
                      <th style={{ width: '18%' }}>File Format</th>
                      <th style={{ width: '17%', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {officialForms.map((f) => (
                      <tr key={f.code}>
                        <td>
                          <span className="evsu-badge-code">{f.code}</span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#0f172a' }}>{f.title}</div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>
                            {f.desc}
                          </div>
                        </td>
                        <td>
                          <span style={{ fontSize: '0.78rem', color: '#475569' }}>{f.format}</span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => handleDownload(f.code, f.title, f.fileName)}
                            className="evsu-download-link"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', font: 'inherit' }}
                          >
                            <i className="fas fa-download" /> Download
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Sidebar: Compliance & Guidelines */}
            <div className="evsu-info-sidebar">
              <div className="evsu-info-panel evsu-info-panel--maroon">
                <h3>Submission Instructions</h3>
                <p>
                  Before submitting any proposal via the faculty portal, ensure full compliance with the following university guidelines:
                </p>
                <ul className="evsu-info-panel__list">
                  <li>
                    <i className="fas fa-check-circle" />
                    <span>Complete Form R-01 (Capsule Proposal) adhering to the word limits.</span>
                  </li>
                  <li>
                    <i className="fas fa-check-circle" />
                    <span>Attach Form R-02 Line-Item Budget detailing PS, MOOE, and CO items.</span>
                  </li>
                  <li>
                    <i className="fas fa-check-circle" />
                    <span>Secure written endorsement from your College Research Coordinator and Dean.</span>
                  </li>
                  <li>
                    <i className="fas fa-check-circle" />
                    <span>Human and biosafety studies must submit Form E-01 for REC clearance.</span>
                  </li>
                </ul>
              </div>

              <div className="evsu-info-panel evsu-info-panel--gold">
                <h3>Technical Review Criteria</h3>
                <p>In-House Review panels evaluate all proposals based on four core criteria:</p>
                <ul className="evsu-info-panel__list">
                  <li>
                    <i className="fas fa-sliders" />
                    <span><strong>Relevance &amp; Significance (25%):</strong> Alignment with URDEA and SDGs.</span>
                  </li>
                  <li>
                    <i className="fas fa-sliders" />
                    <span><strong>Methodology &amp; Rigor (30%):</strong> Sound design and data validation.</span>
                  </li>
                  <li>
                    <i className="fas fa-sliders" />
                    <span><strong>Feasibility &amp; Budget (25%):</strong> Realistic timeline and justifiable LIB.</span>
                  </li>
                  <li>
                    <i className="fas fa-sliders" />
                    <span><strong>Impact &amp; Extension (20%):</strong> Technology transfer and NBC points.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── 7. Priority Research Agenda Clusters ── */}
        <section id="agenda" style={{ scrollMarginTop: '6rem' }}>
          <div className="evsu-section-title">
            <h2>Priority Research Agenda Clusters (EVSU URDEA &amp; DOST-HNRDA)</h2>
            <p>
              Institutional thematic thrusts guiding state-funded investigations, commercialization initiatives,
              and community technology transfers across Eastern Visayas.
            </p>
          </div>

          <div className="evsu-agenda-grid">
            {agendaClusters.map((cl) => (
              <div key={cl.num} className="evsu-agenda-card">
                <div className="evsu-agenda-card__num">{cl.num}</div>
                <h3 className="evsu-agenda-card__title">{cl.title}</h3>
                <p className="evsu-agenda-card__desc">{cl.desc}</p>
                <div className="evsu-agenda-card__sdgs">
                  {cl.sdgs.map((sdg) => (
                    <span key={sdg} className="evsu-agenda-card__sdg-tag">
                      {sdg}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── 8. Official 6-Stage Research Lifecycle Roadmap ── */}
        <section id="lifecycle" style={{ scrollMarginTop: '6rem' }}>
          <div className="evsu-section-title">
            <h2>The EVSU 6-Stage Research Lifecycle</h2>
            <p>
              A standardized, transparent operational pipeline from call announcement to intellectual property
              protection and regional community extension. Click any stage below to review governing procedures.
            </p>
          </div>

          <div className="evsu-roadmap-steps">
            {researchStages.map((st, idx) => (
              <div
                key={st.step}
                className={`evsu-step-card ${selectedStage === idx ? 'evsu-step-card--active' : ''}`}
                onClick={() => setSelectedStage(idx)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedStage(idx)}
              >
                <div className="evsu-step-card__num">{st.step}</div>
                <div className="evsu-step-card__title">{st.title}</div>
                <div className="evsu-step-card__desc">{st.desc}</div>
              </div>
            ))}
          </div>

          {/* Interactive Stage Procedure Details */}
          <div className="evsu-roadmap-detail">
            <div className="evsu-roadmap-detail__icon">
              <i className={`fas ${researchStages[selectedStage].icon}`} />
            </div>
            <div style={{ flex: 1 }}>
              <div className="evsu-roadmap-detail__title">
                Stage {researchStages[selectedStage].step}: {researchStages[selectedStage].title}
              </div>
              <div className="evsu-roadmap-detail__text">
                {researchStages[selectedStage].details}
              </div>
              <div className="evsu-roadmap-detail__meta">
                <div>
                  <strong>Governing Body:</strong> {researchStages[selectedStage].governingBody}
                </div>
                <div>
                  <strong>Timeline:</strong> {researchStages[selectedStage].timeline}
                </div>
                <div>
                  <strong>Prescribed Forms:</strong> {researchStages[selectedStage].formRequired}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 9. Multi-Campus Research Directory ── */}
        <section id="campuses" style={{ scrollMarginTop: '6rem' }}>
          <div className="evsu-section-title">
            <h2>EVSU Campus Research Coordination Network</h2>
            <p>
              Synchronized research oversight connecting the main campus in Tacloban City with satellite
              campuses across the province of Leyte.
            </p>
          </div>

          <div className="evsu-campuses-table">
            <div className="evsu-campuses-grid">
              {campuses.map((cp) => (
                <div key={cp.name} className="evsu-campus-box">
                  <div className="evsu-campus-box__name">{cp.name}</div>
                  <div className="evsu-campus-box__loc">
                    <i className="fas fa-map-pin" style={{ color: '#7c1a22' }} /> {cp.loc}
                  </div>
                  <div className="evsu-campus-box__contact">
                    <i className="fas fa-user-tie" style={{ color: '#64748b' }} />
                    <span>{cp.coordinator}</span>
                  </div>
                  <div className="evsu-campus-box__contact" style={{ marginTop: '0.25rem' }}>
                    <i className="fas fa-envelope" style={{ color: '#64748b' }} />
                    <a
                      href={`mailto:${cp.email}`}
                      style={{ color: '#0369a1', textDecoration: 'none' }}
                    >
                      {cp.email}
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 10. Frequently Asked Questions / Inquiries ── */}
        <section id="faq" style={{ scrollMarginTop: '6rem' }}>
          <div className="evsu-section-title">
            <h2>Frequently Asked Administrative Inquiries</h2>
            <p>
              Official guidance on proposal submission eligibility, academic rank compliance, ethics protocols,
              and financial reporting.
            </p>
          </div>

          <div className="evsu-faq-list">
            {faqs.map((faq, idx) => (
              <div key={faq.q} className="evsu-faq-item">
                <button
                  type="button"
                  className={`evsu-faq-trigger ${activeFaq === idx ? 'evsu-faq-trigger--active' : ''}`}
                  onClick={() => toggleFaq(idx)}
                  aria-expanded={activeFaq === idx}
                >
                  <span>{faq.q}</span>
                  <i className="fas fa-chevron-down" />
                </button>
                {activeFaq === idx && (
                  <div className="evsu-faq-content">
                    {faq.a}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ── 11. Institutional GovPH Footer ── */}
      <footer className="evsu-portal-footer">
        <div className="evsu-footer-container">
          <div className="evsu-footer-col">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
              <img src="/evsu-logo.png" alt="EVSU Crest" style={{ height: 44, width: 'auto' }} />
              <div>
                <div style={{ color: '#ffffff', fontWeight: 800, fontSize: '0.95rem', lineHeight: 1.2 }}>
                  EASTERN VISAYAS STATE UNIVERSITY
                </div>
                <div style={{ color: '#f59e0b', fontSize: '0.72rem', fontWeight: 600 }}>
                  Research Monitoring &amp; Evaluation Office (RMEO)
                </div>
              </div>
            </div>
            <p>
              Office of the Vice President for Research, Development, and Extension (OVPRDE).
              Main Campus, Salazar Street, Tacloban City, 6500 Leyte, Philippines.
            </p>
            <p style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
              In compliance with the Data Privacy Act of 2012 (RA 10173) and Philippine Commission on Higher Education (CHED) research governance guidelines.
            </p>
          </div>

          <div className="evsu-footer-col">
            <h4>Portal Navigation</h4>
            <ul>
              <li><Link to="/login">Faculty Login</Link></li>
              <li><Link to="/register">Account Registration</Link></li>
              <li><a href="#call">Call for Proposals</a></li>
              <li><a href="#toolkit">Downloadable Forms</a></li>
              <li><a href="#agenda">Research Agenda</a></li>
              <li><a href="#campuses">Campus Directory</a></li>
            </ul>
          </div>

          <div className="evsu-footer-col">
            <h4>Research Governance</h4>
            <ul>
              <li><a href="#lifecycle">NBC 461 Compliance Standards</a></li>
              <li><a href="#toolkit">Research Ethics Board (REC)</a></li>
              <li><a href="#agenda">UN Sustainable Development Goals</a></li>
              <li><a href="#toolkit">Line-Item Budgeting &amp; COA Guidelines</a></li>
              <li><a href="#lifecycle">Intellectual Property &amp; ITSO</a></li>
            </ul>
          </div>

          <div className="evsu-footer-col">
            <h4>Affiliated Agencies</h4>
            <ul>
              <li><a href="https://www.evsu.edu.ph" target="_blank" rel="noreferrer">EVSU Official Website</a></li>
              <li><a href="https://ched.gov.ph" target="_blank" rel="noreferrer">Commission on Higher Education (CHED)</a></li>
              <li><a href="https://region8.dost.gov.ph" target="_blank" rel="noreferrer">DOST Region VIII</a></li>
              <li><a href="https://phreb.healthresearch.ph" target="_blank" rel="noreferrer">PHREB Ethics Board</a></li>
              <li><a href="https://www.officialgazette.gov.ph" target="_blank" rel="noreferrer">Official Gazette of the Philippines</a></li>
            </ul>
          </div>
        </div>

        <div className="evsu-footer-bottom">
          <div className="evsu-footer-bottom__container">
            <div>
              &copy; {new Date().getFullYear()} Eastern Visayas State University. All rights reserved.
            </div>
            <div>
              RMEIMS v1.0 • Research Monitoring &amp; Evaluation Information Management System
            </div>
          </div>
        </div>
      </footer>

      {/* ── Download Feedback Toast ── */}
      {downloadToast && (
        <div className="evsu-toast-notice" role="status">
          <i className="fas fa-file-circle-check" style={{ color: '#10b981', fontSize: '1.25rem' }} />
          <span>{downloadToast}</span>
        </div>
      )}
    </div>
  );
}
