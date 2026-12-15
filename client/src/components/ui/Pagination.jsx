export const TABLE_PAGE_SIZES = [25, 50, 100];
export const DEFAULT_TABLE_PAGE_SIZE = TABLE_PAGE_SIZES[0];

export default function Pagination({ meta, onPageChange, pageSizeOptions, onPageSizeChange }) {
  const tableFooter = Boolean(pageSizeOptions?.length && onPageSizeChange);
  if (!meta || (!tableFooter && meta.last_page <= 1)) return null;
  const { page, last_page, per_page } = meta;

  const pages = Array.from({ length: last_page }, (_, i) => i + 1)
    .filter(p => p === 1 || p === last_page || Math.abs(p - page) <= 2);

  return (
    <nav className={`pagination ${tableFooter ? 'pagination--table' : 'pagination--standalone'}`} aria-label="Pagination">
      {tableFooter && (
        <div className="pagination__settings">
          <span>Page {page} of {last_page}</span>
          <label>
            Rows per page
            <select className="form-select" value={per_page} onChange={event => onPageSizeChange(Number(event.target.value))}>
              {pageSizeOptions.map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        </div>
      )}

      {last_page > 1 && (
        <div className="pagination__buttons">
          <button type="button" className="btn btn--ghost btn--sm" disabled={page === 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page" title="Previous page">
            <i className="fas fa-chevron-left" aria-hidden="true" />
            {tableFooter && 'Previous'}
          </button>

          {pages.map((p, index) => (
            <span className="pagination__buttons" key={p}>
              {index > 0 && p - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
              <button
                type="button"
                className={`btn btn--sm${p === page ? ' btn--primary' : ' btn--ghost'}`}
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                style={{ minWidth: 36 }}
              >
                {p}
              </button>
            </span>
          ))}

          <button type="button" className="btn btn--ghost btn--sm" disabled={page === last_page} onClick={() => onPageChange(page + 1)} aria-label="Next page" title="Next page">
            {tableFooter && 'Next'}
            <i className="fas fa-chevron-right" aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
