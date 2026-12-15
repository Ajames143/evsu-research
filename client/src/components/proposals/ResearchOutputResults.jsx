import { Link, useLocation } from 'react-router-dom';
import LoadError from '../ui/LoadError.jsx';
import Pagination, { DEFAULT_TABLE_PAGE_SIZE, TABLE_PAGE_SIZES } from '../ui/Pagination.jsx';
import { CONFERENCE_STATUSES, PUBLICATION_STATUSES } from '../../utils/constants.js';
import { formatDate, humanize } from '../../utils/helpers.js';
import './ResearchOutputResults.css';

const OUTPUT_VIEWS = {
  publication: { label: 'Publications', path: '/publications' },
  presentation: { label: 'Presentations', path: '/presentations' },
  tech_transfer: { label: 'Technology transfer records', path: '/tech-transfer' },
  commercialization: { label: 'Commercialization records', path: '/commercialization' },
  policy: { label: 'Policy outputs', path: '/policies' },
};

export default function ResearchOutputResults({ result, track = 'publication' }) {
  const { pathname, search } = useLocation();
  const { rows, total, loading, error, page, lastPage, setPage, refetch } = result;
  const { publicationRowsPerPage, setPublicationRowsPerPage } = result;
  if (error) return <LoadError message={error} onRetry={refetch} />;
  const { label, path } = OUTPUT_VIEWS[track];
  const recordsLink = (id) => ({
    pathname: path,
    search: `?${new URLSearchParams({ research_return: `${pathname}${search}`, ...(id ? { view: id } : {}) })}`,
  });
  const isPublication = track === 'publication';
  const showPublicationPagination = isPublication && !loading && total > DEFAULT_TABLE_PAGE_SIZE;
  const statusLabels = isPublication ? PUBLICATION_STATUSES : track === 'presentation' ? CONFERENCE_STATUSES : {};

  return (
    <section className={showPublicationPagination ? 'card research-output--paginated' : 'card'} aria-label={label} aria-busy={loading}>
      <div className="research-output__actions">
        <Link
          to={recordsLink()}
          className="btn btn--secondary btn--sm research-output__link"
          data-track={track}
        >
          Open {label.toLowerCase()}
        </Link>
      </div>
      {loading ? <p role="status">Loading {label.toLowerCase()}…</p> : rows.length === 0 ? (
        <p>No {label.toLowerCase()} match your filters.</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr><th>Title</th><th>{isPublication ? 'Author' : 'Researcher'}</th>{isPublication && <th>Co-Author(s)</th>}
                <th>{isPublication ? 'Publication date' : 'Date'}</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map(row => {
                const date = row.publication_date || row.output_date;
                const status = isPublication ? row.publication_status || 'published' : row.status;
                return <tr key={`${row.record_type || track}:${row.id}`}>
                  <td>{isPublication ? <Link to={recordsLink(row.id)}>{row.title}</Link> : row.title}</td>
                  <td>{isPublication ? [row.first_name, row.last_name].filter(Boolean).join(' ') : row.author || '—'}</td>
                  {isPublication && <td>{[row.co_author_names, row.co_authors].filter(Boolean).join(', ') || '—'}</td>}
                  <td>{date ? formatDate(date) : row.publication_year || '—'}</td>
                  <td>{statusLabels[status] || humanize(status)}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
      )}
      {showPublicationPagination && (
        <Pagination
          meta={{ page, last_page: lastPage, per_page: publicationRowsPerPage }}
          onPageChange={setPage}
          pageSizeOptions={TABLE_PAGE_SIZES}
          onPageSizeChange={setPublicationRowsPerPage}
        />
      )}
      {!isPublication && !loading && lastPage > 1 && (
        <nav className="cluster" aria-label={`${label} pages`}>
          <button className="btn btn--ghost btn--sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {lastPage} · {total} {label.toLowerCase()}</span>
          <button className="btn btn--ghost btn--sm" disabled={page === lastPage} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </section>
  );
}
