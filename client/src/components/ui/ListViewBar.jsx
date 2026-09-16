import { useState } from 'react';
import { saveBlobResponse, todayStamp } from '../../utils/download.js';

const FORMAT_ICONS = { xlsx: 'fa-file-excel', csv: 'fa-file-csv' };
const FORMAT_LABELS = { xlsx: 'Excel', csv: 'CSV' };

/**
 * Download the current filtered selection.
 *
 * @param {(params) => Promise} request — an axios call with responseType 'blob'
 * @param {string} basename — e.g. 'evsu-proposals'; the date and extension are appended
 */
export function useExport(request, basename) {
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  const run = async (format, params) => {
    setExporting(format);
    setError('');
    try {
      const res = await request({ ...params, format });
      saveBlobResponse(res, `${basename}-${todayStamp()}.${format}`);
    } catch {
      setError('Could not export. Please try again.');
    } finally {
      setExporting('');
    }
  };

  return { exporting, error, run };
}

/**
 * The List | Analytics switch above a filtered list, with export buttons for
 * the current selection. Pairs with useUrlState('view') and useExport.
 */
export default function ListViewBar({ view, onViewChange, formats = [], exporting = '', onExport }) {
  return (
    <div className="list-view-bar">
      <div className="tabs" role="tablist" aria-label="View">
        {[['list', 'List', 'fa-table-list'], ['analytics', 'Analytics', 'fa-chart-column']].map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            className={`tabs__item${view === key ? ' active' : ''}`}
            onClick={() => onViewChange(key)}
          >
            <i className={`fas ${icon}`} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      {formats.length > 0 && (
        <div className="filter-bar__actions">
          {formats.map(format => (
            <button
              key={format}
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={!!exporting}
              onClick={() => onExport(format)}
              title={`Export the filtered selection as ${FORMAT_LABELS[format]}`}
            >
              <i className={`fas ${exporting === format ? 'fa-spinner fa-spin' : FORMAT_ICONS[format]}`} aria-hidden="true" />
              {FORMAT_LABELS[format]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
