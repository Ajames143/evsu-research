/**
 * Pagination parsing and metadata, in one place.
 *
 * Every list endpoint used to re-derive page / per_page / offset by hand, with
 * slightly different clamps. These helpers keep the contract identical across
 * endpoints: page >= 1, per_page capped, offset computed once.
 */

/** Parse ?page / ?per_page into { page, perPage, offset }. */
function parsePagination(query = {}, { defaultPerPage = 20, maxPerPage = 100, maxPage = 10000 } = {}) {
  const page    = Math.min(maxPage, Math.max(1, parseInt(query.page, 10) || 1));
  const perPage = Math.max(1, Math.min(parseInt(query.per_page, 10) || defaultPerPage, maxPerPage));
  return { page, perPage, offset: (page - 1) * perPage };
}

/** Build the `meta` block list endpoints return alongside their rows. */
function buildMeta(total, { page, perPage }) {
  return { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) };
}

module.exports = { parsePagination, buildMeta };
