/**
 * Helpers for a filled certificate that arrives as a Word document.
 */

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** The server sends the .docx base64-encoded inside the JSON render response. */
export function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function downloadBytes(bytes, fileName, type = DOCX_MIME) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const escapeHtml = (value) => String(value).replace(/[&<>"]/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
));

/**
 * Prints what DocxPreview drew. The preview holds its own stylesheet next to
 * the pages, so copying the host's markup carries the layout with it. The
 * printed page is sized from the document's own page (docx-preview writes it
 * on each section), with no browser margin, so the Word margins are the only
 * margins — the certificate prints the way it was designed.
 *
 * Returns false when the browser blocked the print window.
 */
export function printDocxPreview(host, title) {
  if (!host) return true;

  const page = host.querySelector('section.docx');
  const pageSize = page?.style.width && (page.style.minHeight || page.style.height)
    ? `${page.style.width} ${page.style.minHeight || page.style.height}`
    : 'auto';

  const printWindow = window.open('', '_blank', 'width=900,height=1000');
  if (!printWindow) return false;

  printWindow.document.write(`<!DOCTYPE html>
<html>
  <head>
    <title>${escapeHtml(title)}</title>
    <style>
      @page { size: ${pageSize}; margin: 0; }
      html, body { margin: 0; padding: 0; background: #ffffff; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      .docx-wrapper { background: none !important; padding: 0 !important; display: block !important; }
      .docx-wrapper > section.docx { margin: 0 !important; box-shadow: none !important; break-after: page; }
      .docx-wrapper > section.docx:last-child { break-after: auto; }
    </style>
  </head>
  <body>
    ${host.innerHTML}
    <script>
      window.onload = function () {
        setTimeout(function () { window.print(); window.close(); }, 300);
      };
    </script>
  </body>
</html>`);
  printWindow.document.close();
  return true;
}
