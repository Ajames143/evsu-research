const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

/**
 * Fills placeholders inside a Word (.docx) file and hands back another .docx.
 *
 * The text is replaced in the document's own XML, so everything Word laid out —
 * page size, margins, the form's header table, the logo, fonts, borders — comes
 * through untouched. Only the words inside the placeholders change.
 *
 * Two placeholder styles are read: [Bracket Tags], which is how the EVSU forms
 * mark their blanks, and {{snake_case}}, which templates uploaded before the
 * forms were adopted used. The braces are rewritten to brackets first, so the
 * values themselves are substituted in a single pass and a value that happens
 * to contain a bracket is never read as another placeholder.
 */

/**
 * Hand-typed forms are not always tidy — the Published form ships with a
 * doubled "]]". A stray bracket is left as text rather than failing the whole
 * document, and the upload check warns about it.
 */
const LENIENT_SYNTAX = { allowUnopenedTag: true, allowUnclosedTag: true };

class DocxTemplateError extends Error {
  constructor(explanations, { fromTemplate }) {
    super(explanations.join(' '));
    this.name = 'DocxTemplateError';
    this.explanations = explanations;
    // True when the file is a readable .docx whose placeholders are malformed;
    // false when the file could not be opened as a Word document at all.
    this.fromTemplate = fromTemplate;
  }
}

function compile(buffer, delimiters, parser) {
  return new Docxtemplater(new PizZip(buffer), {
    delimiters,
    parser,
    paragraphLoop: true,
    linebreaks: true,
    errorLogging: false,
    syntax: LENIENT_SYNTAX,
  });
}

/**
 * @param {Buffer} template  the uploaded .docx
 * @param {object} options
 * @param {(tag: string) => string|null} options.resolveKey  placeholder text → canonical key
 * @param {Record<string, string>} options.values             canonical key → text to print
 * @returns {{ buffer: Buffer, unknown: string[], usage: Record<string, number>, text: string }}
 *   the filled document; the placeholders nothing matched (left in the
 *   document as written); how many times each known key was filled; and the
 *   template's body text, for checks on the template itself.
 */
function fillDocx(template, { resolveKey, values }) {
  const unknown = new Set();
  const usage = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(values, key);

  try {
    const legacy = compile(template, { start: '{{', end: '}}' }, (tag) => ({
      get: () => {
        const key = resolveKey(tag);
        return key ? `[${key}]` : `{{${tag}}}`;
      },
    }));
    legacy.render();
    const bracketed = legacy.getZip().generate({ type: 'nodebuffer' });

    const doc = compile(bracketed, { start: '[', end: ']' }, (tag) => ({
      get: () => {
        const key = resolveKey(tag);
        if (key && has(key)) {
          usage[key] = (usage[key] || 0) + 1;
          return values[key] == null ? '' : String(values[key]);
        }
        // An unknown placeholder stays visible, so a typo in the template shows
        // up on the preview instead of silently printing a blank.
        unknown.add(tag.trim());
        return `[${tag}]`;
      },
    }));
    const text = doc.getFullText();
    doc.render();

    return {
      buffer: doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' }),
      unknown: [...unknown],
      usage,
      text,
    };
  } catch (err) {
    const explanations = (err.properties?.errors || [])
      .map(e => e.properties?.explanation)
      .filter(Boolean);
    throw new DocxTemplateError(
      explanations.length ? explanations : [err.message],
      { fromTemplate: explanations.length > 0 }
    );
  }
}

const escapeXml = (value) => String(value).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]
));

/** Text width, in twips, of the page a body's last section describes. */
function textWidth(xml) {
  const section = xml.slice(xml.lastIndexOf('<w:sectPr'));
  const attr = (tag, name) => {
    const m = section.match(new RegExp(`<w:${tag}[^>]*[ ]w:${name}="([0-9]+)"`));
    return m ? Number(m[1]) : null;
  };
  // Word's defaults: US Letter with one-inch margins.
  const page = attr('pgSz', 'w') ?? 12240;
  const left = attr('pgMar', 'left') ?? attr('pgMar', 'start') ?? 1440;
  const right = attr('pgMar', 'right') ?? attr('pgMar', 'end') ?? 1440;
  const width = page - left - right;
  return width > 0 ? width : 9360;
}

/**
 * Stamps a one-line notice at the end of a filled .docx — the computer-generated
 * statement on the left and the certificate ID on the right, as the built-in
 * certificate layout prints them — so a certificate drawn from an office's own
 * Word form carries it too without every template having to remember it.
 *
 * The paragraph goes just before the body's closing section properties, so it
 * follows the last line of the form and inherits its page setup. A right-aligned
 * tab stop at the page's text width pushes the right-hand text to the margin.
 * It is 7pt with 18pt of space above, to set it off from the form without
 * taking much of the page.
 *
 * @param {Buffer} buffer  a filled .docx
 * @param {{ left: string, right: string }} notice
 * @returns {Buffer}
 */
function appendNotice(buffer, { left, right }) {
  const zip = new PizZip(buffer);
  const file = zip.file('word/document.xml');
  if (!file) return buffer;

  const xml = file.asText();
  const run = (content) => '<w:r><w:rPr><w:sz w:val="14"/><w:szCs w:val="14"/><w:color w:val="64748B"/></w:rPr>'
    + `${content}</w:r>`;
  const text = (value) => `<w:t xml:space="preserve">${escapeXml(value)}</w:t>`;
  const paragraph = '<w:p><w:pPr>'
    + `<w:tabs><w:tab w:val="right" w:pos="${textWidth(xml)}"/></w:tabs>`
    + '<w:spacing w:before="360" w:after="0"/></w:pPr>'
    + `${run(text(left))}${run('<w:tab/>')}${run(text(right))}</w:p>`;

  // The body's last <w:sectPr> closes the document; the notice sits above it.
  const bodyEnd = xml.lastIndexOf('</w:body>');
  if (bodyEnd === -1) return buffer;
  const sectStart = xml.lastIndexOf('<w:sectPr', bodyEnd);
  const insertAt = sectStart > xml.lastIndexOf('</w:p>', bodyEnd) ? sectStart : bodyEnd;

  zip.file('word/document.xml', xml.slice(0, insertAt) + paragraph + xml.slice(insertAt));
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = { fillDocx, appendNotice, DocxTemplateError };
