import { useEffect, useRef, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import { certificatesApi } from '../../api/certificatesApi';
import { formatDate } from '../../utils/helpers.js';
import { parseIndexTypes, PUBLICATION_INDEX_TYPES } from '../../utils/constants.js';

export default function CertificateViewModal({ open, onClose, certificate }) {
  const certRef = useRef(null);
  const [downloading, setDownloading] = useState(false);

  // How this certificate should be drawn. The office may have uploaded a Word
  // or PDF template that replaces the built-in layout, so the server decides
  // and this only renders what comes back. `builtin` until it answers, so the
  // certificate is never blank while the request is in flight.
  const [template, setTemplate] = useState({ format: 'builtin' });

  useEffect(() => {
    if (!open || !certificate?.id) return;
    let cancelled = false;

    setTemplate({ format: 'builtin' });
    certificatesApi.render(certificate.id)
      .then(({ data }) => { if (!cancelled) setTemplate(data); })
      .catch(() => { /* the built-in layout already showing is the fallback */ });

    return () => { cancelled = true; };
  }, [open, certificate?.id]);

  if (!certificate) return null;

  const usingHtmlTemplate = template.format === 'html' && template.html;
  const usingPdfTemplate = template.format === 'pdf' && template.url;

  const authorName = [
    certificate.faculty_first_name,
    certificate.faculty_middle_name ? `${certificate.faculty_middle_name[0]}.` : '',
    certificate.faculty_last_name,
  ].filter(Boolean).join(' ');

  const allAuthors = [
    authorName,
    certificate.linked_co_authors,
    certificate.external_co_authors,
  ].filter(Boolean).join(', ');

  const indexList = parseIndexTypes(certificate.index_type);
  const formattedIndexing = indexList
    .map(t => PUBLICATION_INDEX_TYPES[t] || t)
    .join(', ') || 'Peer-Reviewed / Institutional Index';

  const issueDateFormatted = certificate.approved_at || certificate.ready_at || certificate.created_at;
  const issueDate = new Date(issueDateFormatted);
  const issueDay = issueDate.getDate();
  const issueMonth = issueDate.toLocaleString('default', { month: 'long' });
  const issueYear = issueDate.getFullYear();

  const handlePrint = () => {
    // A PDF template is already a page; hand it to the browser's own viewer
    // rather than trying to wrap markup that does not exist.
    if (usingPdfTemplate) {
      window.open(template.url, '_blank', 'noopener');
      return;
    }

    const printContent = certRef.current;
    if (!printContent) return;

    const printWindow = window.open('', '_blank', 'width=1100,height=800');
    if (!printWindow) {
      alert('Please allow popups to print the certificate.');
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Research Certificate - ${certificate.certificate_id}</title>
          <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css" />
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800;900&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Great+Vibes&display=swap" rel="stylesheet">
          <style>
            @page {
              size: A4 landscape;
              margin: 0;
            }
            body {
              margin: 0;
              padding: 0;
              background: #ffffff;
              display: flex;
              justify-content: center;
              align-items: center;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .certificate-frame {
              width: 1000px;
              min-height: 700px;
              box-sizing: border-box;
              margin: auto;
            }
            /* The print window is a fresh document, so the app stylesheet is
               not there — custom-template markup needs its rules repeated. */
            .certificate-template-body {
              color: #1e293b;
              font-size: 0.95rem;
              line-height: 1.6;
              text-align: left;
              font-family: 'Plus Jakarta Sans', 'Segoe UI', sans-serif;
            }
            .certificate-template-body p { margin: 0 0 0.75em; }
            .certificate-template-body h1,
            .certificate-template-body h2,
            .certificate-template-body h3 { margin: 0 0 0.5em; color: #7C3338; line-height: 1.25; }
            .certificate-template-body h1 { font-size: 1.9rem; text-align: center; }
            .certificate-template-body h2 { font-size: 1.4rem; text-align: center; }
            .certificate-template-body ul,
            .certificate-template-body ol { margin: 0 0 0.75em 1.5em; }
            .certificate-template-body img { max-width: 100%; height: auto; }
            .certificate-template-body table { width: 100%; border-collapse: collapse; margin: 0 0 0.75em; }
            .certificate-template-body td,
            .certificate-template-body th { padding: 6px 8px; vertical-align: top; }
          </style>
        </head>
        <body>
          <div class="certificate-frame">
            ${printContent.innerHTML}
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
                window.close();
              }, 400);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleDownloadPdf = async () => {
    if (usingPdfTemplate) {
      window.open(template.url, '_blank', 'noopener');
      return;
    }
    if (!certRef.current) return;
    setDownloading(true);

    try {
      const { default: html2pdf } = await import('html2pdf.js');
      const element = certRef.current;
      const opt = {
        margin: [0.3, 0.3, 0.3, 0.3],
        filename: `EVSU-Research-Certificate-${certificate.certificate_id}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2.5, useCORS: true, logging: false },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'landscape' },
      };

      await html2pdf().set(opt).from(element).save();
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Could not generate PDF. Please use the Print button to print or save as PDF.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Research Certificate Preview — ${certificate.certificate_id}`}
      size="xl"
      footer={(
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <i className="fas fa-check-double" style={{ color: 'var(--color-success)' }} />
            Official RMEO Computer-Generated Certificate
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={handlePrint}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <i className="fas fa-print" />
              {usingPdfTemplate ? 'Open PDF to Print' : 'Print Certificate'}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleDownloadPdf}
              disabled={downloading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {downloading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-file-pdf" />}
              {downloading ? 'Generating PDF...' : usingPdfTemplate ? 'Open PDF' : 'Download PDF'}
            </button>
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      )}
    >
      {/* Pickup Status Alert Banner */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: 'var(--space-3) var(--space-4)',
          marginBottom: 'var(--space-4)',
          borderRadius: 'var(--radius-md)',
          background: certificate.status === 'ready_for_pickup' ? 'rgba(22, 163, 74, 0.1)' : 'rgba(217, 119, 6, 0.1)',
          border: `1px solid ${certificate.status === 'ready_for_pickup' ? 'rgba(22, 163, 74, 0.3)' : 'rgba(217, 119, 6, 0.3)'}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: certificate.status === 'ready_for_pickup' ? 'var(--color-success)' : 'var(--color-warning)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.9rem',
              flexShrink: 0,
            }}
          >
            <i className={`fas ${certificate.status === 'ready_for_pickup' ? 'fa-building-circle-check' : 'fa-clock'}`} />
          </div>
          <div>
            <div style={{ fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-primary)' }}>
              {certificate.status === 'ready_for_pickup'
                ? 'Certificate is Ready to Be Picked Up (Indicated by RMEO)'
                : 'Certificate Request Under Review / Processing by RMEO'}
            </div>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
              <strong>Office:</strong> {certificate.pickup_location || 'Research, Monitoring and Evaluation Office (RMEO), EVSU Main Campus'}
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <span className={`badge ${certificate.status === 'ready_for_pickup' ? 'badge--approved' : 'badge--pending'}`}>
            {certificate.status === 'ready_for_pickup' ? 'Ready for Pickup' : 'Pending RMEO Approval'}
          </span>
        </div>
      </div>

      {/* ── Active template notice ── */}
      {(usingHtmlTemplate || usingPdfTemplate || template.template_error) && (
        <div
          className="alert alert--info"
          style={{ fontSize: 'var(--text-xs)', padding: 'var(--space-3)', marginBottom: 'var(--space-4)' }}
        >
          <i className="fas fa-file-word" style={{ marginRight: 8 }} />
          {template.template_error
            ? template.template_error
            : `Rendered from the office's custom template${template.file_name ? ` (${template.file_name})` : ''}.`}
          {template.unknown_placeholders?.length > 0 && (
            <div style={{ marginTop: 4, color: 'var(--color-warning)' }}>
              Unrecognised placeholders will print as written:{' '}
              {template.unknown_placeholders.map(p => `{{${p}}}`).join(', ')}
            </div>
          )}
        </div>
      )}

      {/* A PDF template is a finished page; it cannot have text merged into it,
          so it is shown as it is and printed from the viewer's own controls. */}
      {usingPdfTemplate ? (
        <iframe
          title={`Certificate template — ${certificate.certificate_id}`}
          src={template.url}
          style={{
            width: '100%',
            height: '65vh',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-lg)',
            background: '#e2e8f0',
          }}
        />
      ) : (
      /* ── Scrollable Certificate Container ── */
      <div
        style={{
          background: '#e2e8f0',
          padding: 'var(--space-6)',
          borderRadius: 'var(--radius-lg)',
          overflowX: 'auto',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        {/* Printable Certificate Page */}
        <div
          ref={certRef}
          className="certificate-document"
          style={{
            width: '940px',
            minHeight: '660px',
            background: '#ffffff',
            boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
            position: 'relative',
            padding: '40px 50px',
            boxSizing: 'border-box',
            fontFamily: "'Plus Jakarta Sans', 'Segoe UI', sans-serif",
            color: '#1e293b',
            // A custom template brings its own frame; the built-in maroon
            // border would fight with whatever the office designed.
            border: usingHtmlTemplate ? 'none' : '12px solid #7C3338',
            outline: usingHtmlTemplate ? 'none' : '3px solid #D97706',
            outlineOffset: '-8px',
          }}
        >
          {usingHtmlTemplate ? (
            /* The office's own Word layout, with its placeholders filled in.
               Print and PDF export read this same node, so a custom template
               prints exactly as it previews. */
            <div
              className="certificate-template-body"
              dangerouslySetInnerHTML={{ __html: template.html }}
            />
          ) : (
          <>
          {/* Subtle Watermark Background */}
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '320px',
              height: '320px',
              backgroundImage: 'url(/evsu-logo.png)',
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'center',
              backgroundSize: 'contain',
              opacity: 0.05,
              pointerEvents: 'none',
              zIndex: 0,
            }}
          />

          {/* Certificate Inner Content */}
          <div style={{ position: 'relative', zIndex: 1, textAlign: 'center' }}>
            {/* Header with Dual Logos */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 }}>
              <img
                src="/evsu-logo.png"
                alt="EVSU Crest"
                style={{ width: 80, height: 80, objectFit: 'contain' }}
              />
              <div style={{ flex: 1, padding: '0 15px' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#475569' }}>
                  Republic of the Philippines
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, fontFamily: "'Cinzel', 'Times New Roman', serif", color: '#7C3338', letterSpacing: '0.04em', margin: '3px 0' }}>
                  EASTERN VISAYAS STATE UNIVERSITY
                </div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: '#1e293b' }}>
                  Research, Monitoring and Evaluation Office (RMEO)
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  Tacloban City, Leyte 6500 Philippines • http://www.evsu.edu.ph
                </div>
              </div>
              <img
                src="/rmeims-logo3.png"
                alt="RMEO Seal"
                style={{ width: 80, height: 80, objectFit: 'contain' }}
              />
            </div>

            {/* Gold Divider Line */}
            <div style={{ height: 2, background: 'linear-gradient(to right, #7C3338, #D97706, #7C3338)', margin: '12px auto 16px', width: '85%' }} />

            {/* Certificate Title */}
            <div style={{ margin: '16px 0 10px' }}>
              <div
                style={{
                  fontFamily: "'Cinzel', 'Times New Roman', serif",
                  fontSize: '1.75rem',
                  fontWeight: 900,
                  letterSpacing: '0.07em',
                  color: '#7C3338',
                  textTransform: 'uppercase',
                }}
              >
                Certificate of Research Publication
              </div>
              <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: '#64748b', marginTop: 4 }}>
                This is to certify that the published research output described herein is officially validated and recorded in EVSU RMEIMS.
              </div>
            </div>

            {/* Certifies That Wording */}
            <div style={{ fontSize: '0.9rem', color: '#475569', margin: '18px 0 8px', fontStyle: 'italic' }}>
              This official certification is proudly conferred to:
            </div>

            {/* Lead Author & Co-Authors */}
            <div
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: '1.5rem',
                fontWeight: 700,
                color: '#0f172a',
                borderBottom: '1px solid #cbd5e1',
                display: 'inline-block',
                paddingBottom: 4,
                marginBottom: 6,
                maxWidth: '85%',
              }}
            >
              {allAuthors}
            </div>
            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#7C3338', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 16 }}>
              {certificate.department_name ? `${certificate.department_name} • ` : ''}{certificate.faculty_campus || 'EVSU Main Campus'}
            </div>

            {/* Paper Details Section */}
            <div style={{ fontSize: '0.85rem', color: '#334155', maxWidth: '88%', margin: '0 auto 12px', lineHeight: 1.6 }}>
              for having successfully published the scholarly research work entitled:
            </div>

            <div
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: '1.15rem',
                fontWeight: 700,
                fontStyle: 'italic',
                color: '#1e293b',
                background: 'rgba(124, 51, 56, 0.04)',
                borderLeft: '4px solid #7C3338',
                borderRight: '4px solid #7C3338',
                padding: '10px 24px',
                borderRadius: 4,
                maxWidth: '86%',
                margin: '0 auto 14px',
                lineHeight: 1.45,
              }}
            >
              &ldquo;{certificate.publication_title}&rdquo;
            </div>

            {/* Bibliographic / Indexing Data Grid */}
            <div
              style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '12px 24px',
                fontSize: '0.78rem',
                color: '#334155',
                padding: '6px 18px',
                borderRadius: 20,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                marginBottom: 20,
              }}
            >
              {certificate.journal_name && (
                <div>
                  <strong>Journal:</strong> <em>{certificate.journal_name}</em>
                </div>
              )}
              {certificate.volume_no && (
                <div>
                  <strong>Vol/Issue:</strong> Vol. {certificate.volume_no} {certificate.issue_no ? `No. ${certificate.issue_no}` : ''}
                </div>
              )}
              <div>
                <strong>Indexing:</strong> <span style={{ color: '#b45309', fontWeight: 700 }}>{formattedIndexing}</span>
              </div>
              <div>
                <strong>Year of Publication:</strong> <strong>{certificate.publication_year || 'Recorded'}</strong>
              </div>
            </div>

            {/* Issuance sentence */}
            <div style={{ fontSize: '0.82rem', color: '#475569', marginBottom: 28 }}>
              Given this <strong>{issueDay}th</strong> day of <strong>{issueMonth} {issueYear}</strong> at the Research, Monitoring and Evaluation Office,
              Eastern Visayas State University, Tacloban City, Philippines.
            </div>

            {/* Signatories Section */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                marginTop: 20,
                padding: '0 40px',
              }}
            >
              {/* Left Signatory: Head of Research */}
              <div style={{ textAlign: 'center', width: '280px' }}>
                <div style={{ height: 35, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontFamily: "'Great Vibes', cursive", fontSize: '1.6rem', color: '#1e3a8a', opacity: 0.85 }}>
                    {certificate.head_of_research_name?.split(' ')[0] || 'Signed'}
                  </span>
                </div>
                <div style={{ borderTop: '1.5px solid #1e293b', paddingTop: 6, fontWeight: 700, fontSize: '0.88rem', color: '#0f172a', textTransform: 'uppercase' }}>
                  {certificate.head_of_research_name || 'James Pedrera, M.Sc.'}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                  {certificate.head_of_research_title || 'Head of Research / Research Coordinator'}
                </div>
              </div>

              {/* Center Seal Icon */}
              <div style={{ textAlign: 'center', width: '120px' }}>
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: '50%',
                    border: '2px dashed #D97706',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto',
                    color: '#D97706',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                  }}
                >
                  <i className="fas fa-stamp" style={{ fontSize: '1.1rem', marginBottom: 2 }} />
                  <span>RMEO</span>
                </div>
              </div>

              {/* Right Signatory: Director */}
              <div style={{ textAlign: 'center', width: '280px' }}>
                <div style={{ height: 35, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span style={{ fontFamily: "'Great Vibes', cursive", fontSize: '1.6rem', color: '#1e3a8a', opacity: 0.85 }}>
                    {certificate.director_name?.split(' ')[0] || 'Signed'}
                  </span>
                </div>
                <div style={{ borderTop: '1.5px solid #1e293b', paddingTop: 6, fontWeight: 700, fontSize: '0.88rem', color: '#0f172a', textTransform: 'uppercase' }}>
                  {certificate.director_name || 'Roseanna H. Refuerzo, Ph.D.'}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
                  {certificate.director_title || 'Director, Research Monitoring and Evaluation Office'}
                </div>
              </div>
            </div>

            {/* Official Computer-Generated Notice & Unique ID Bar */}
            <div
              style={{
                marginTop: 24,
                paddingTop: 10,
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.68rem',
                color: '#64748b',
              }}
            >
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontWeight: 800, color: '#7C3338', letterSpacing: '0.03em', textTransform: 'uppercase' }}>
                  ★ This is a Computer Generated, unique ID certification.
                </div>
                <div>
                  No physical signature is required for electronic validation. Institutional copy on file at RMEO.
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 700, color: '#0f172a', letterSpacing: '0.04em' }}>
                  Certificate ID: <span style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: '#7C3338' }}>{certificate.certificate_id}</span>
                </div>
                <div style={{ fontSize: '0.65rem', color: '#94a3b8' }}>
                  Generated on {formatDate(issueDateFormatted)} • EVSU RMEIMS
                </div>
              </div>
            </div>
          </div>
          </>
          )}
        </div>
      </div>
      )}
    </Modal>
  );
}
