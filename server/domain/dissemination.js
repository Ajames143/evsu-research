/**
 * Dissemination vocabulary — the kinds of output a researcher reports, and the
 * documents a presented paper carries.
 */

/**
 * A creative work (an exhibit, performance, or published literary or design
 * piece) is recorded here too; it is what a Creative Work certificate certifies.
 */
const CREATIVE_WORK_TYPE = 'creative_work';

const VALID_TYPES = ['conference_presentation', 'patent', 'citation', 'media_coverage', CREATIVE_WORK_TYPE];

/** The reach of a presentation. Only meaningful on a conference_presentation
 *  row; the other types leave it null. */
const PRESENTATION_TYPES = ['regional', 'national', 'international'];

/**
 * Where a conference paper is (migration 090). Only presented papers, or ones
 * also published in the proceedings, count as presentations.
 */
const CONFERENCE_STATUSES = ['not_submitted', 'submitted', 'accepted', 'presented', 'published_in_proceedings'];
const PRESENTED_STATUSES = ['presented', 'published_in_proceedings'];

/** SQL: keep dissemination rows that count — any non-conference row, or a conference paper actually presented. */
function countsAsDisseminated(alias) {
  const p = alias ? `${alias}.` : '';
  return `(${p}type <> 'conference_presentation' OR ${p}conference_status IN ('presented', 'published_in_proceedings'))`;
}

/**
 * The four documents a presented paper carries, ordered as they are asked for
 * on the form — which is also roughly the order they arrive in.
 *
 * 'combined' is the alternative to those four: one scanned packet holding all
 * of them, for filers who never split it apart. It is a slot like any other —
 * the unique key on (record_id, doc_type) keeps it to one file per record.
 */
const PRESENTATION_DOC_TYPES = ['abstract', 'acceptance', 'travel_authority', 'certificate', 'combined'];

const COMBINED_DOC_TYPE = 'combined';

// A single-file packet is four documents in one, so it gets more room.
const MAX_DOC_BYTES      = 10 * 1024 * 1024;
const MAX_COMBINED_BYTES = 25 * 1024 * 1024;

/** The size ceiling for one slot. */
function maxBytesFor(docType) {
  return docType === COMBINED_DOC_TYPE ? MAX_COMBINED_BYTES : MAX_DOC_BYTES;
}

/** A document slot's name as it should read in a message to the filer. */
function docTypeLabel(docType) {
  return docType.replace('_', ' ');
}

module.exports = {
  CREATIVE_WORK_TYPE,
  VALID_TYPES,
  PRESENTATION_TYPES,
  CONFERENCE_STATUSES,
  PRESENTED_STATUSES,
  countsAsDisseminated,
  PRESENTATION_DOC_TYPES,
  COMBINED_DOC_TYPE,
  MAX_DOC_BYTES,
  MAX_COMBINED_BYTES,
  maxBytesFor,
  docTypeLabel,
};
