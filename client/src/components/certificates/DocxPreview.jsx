import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

/**
 * Draws a Word document in the page the way Word lays it out — page size,
 * margins, header tables, embedded logos, fonts and borders — using
 * docx-preview, rather than converting it to loose HTML that loses the form.
 *
 * The ref resolves to the element holding the rendered pages (and their
 * stylesheet), which is what printDocxPreview copies.
 */
const RENDER_OPTIONS = {
  className: 'docx',
  inWrapper: true,
  ignoreWidth: false,
  ignoreHeight: false,
  breakPages: true,
  renderHeaders: true,
  renderFooters: true,
  experimental: true,
  // Images inline as data URIs, so a print window opened from the markup still
  // has them after this component's object URLs are gone.
  useBase64URL: true,
};

const DocxPreview = forwardRef(function DocxPreview({ data, minHeight = 320 }, ref) {
  const hostRef = useRef(null);
  const [state, setState] = useState('loading');

  useImperativeHandle(ref, () => hostRef.current, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!data || !host) return undefined;
    let cancelled = false;

    setState('loading');
    // Loaded on demand: only a certificate with a Word template needs it.
    import('docx-preview')
      .then(({ renderAsync }) => renderAsync(data, host, host, RENDER_OPTIONS))
      .then(() => { if (!cancelled) setState('ready'); })
      .catch((err) => {
        console.error('Word preview failed:', err);
        if (!cancelled) setState('error');
      });

    return () => { cancelled = true; };
  }, [data]);

  return (
    <div
      style={{
        position: 'relative',
        minHeight,
        maxWidth: '100%',
        overflow: 'auto',
        borderRadius: 'var(--radius-lg)',
        background: '#e2e8f0',
      }}
    >
      {state === 'loading' && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="spinner spinner--md" />
        </div>
      )}
      {state === 'error' && (
        <div className="alert alert--danger" style={{ margin: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
          <i className="fas fa-circle-exclamation" style={{ marginRight: 8 }} />
          This Word document could not be displayed here. Download it to open it in Word.
        </div>
      )}
      <div ref={hostRef} />
    </div>
  );
});

export default DocxPreview;
