import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { publicationsApi } from '../api/publicationsApi.js';
import { proposalsApi } from '../api/proposalsApi.js';
import { DEFAULT_TABLE_PAGE_SIZE } from '../components/ui/Pagination.jsx';

export const OUTPUT_RECORD_TRACKS = ['publication', 'presentation', 'tech_transfer', 'commercialization', 'policy'];

export function useResearchTrack() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('track');
  const track = [...OUTPUT_RECORD_TRACKS, 'ongoing', 'funding', 'complete_paper'].includes(requested) ? requested : 'all';

  function setTrack(nextTrack) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (nextTrack === 'all') next.delete('track');
      else next.set('track', nextTrack);
      return next;
    }, { replace: true });
  }

  return [track, setTrack];
}

export function useResearchOutputs({ track, search, year, quarter, dateFrom, dateTo }) {
  const { user } = useAuth();
  const scope = `${user?.id}:${user?.instructor_id}:${user?.role}`;
  const active = OUTPUT_RECORD_TRACKS.includes(track);
  const publicationActive = track === 'publication';
  const filters = JSON.stringify({
    search: search.trim() || undefined,
    year: year === 'all' ? undefined : year,
    quarter: quarter === 'all' ? undefined : quarter,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  });
  const [publicationRowsPerPage, setPublicationRowsPerPage] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const publicationPageSize = publicationActive ? publicationRowsPerPage : 1;
  const pageKey = `${scope}:${filters}:${track}:${publicationPageSize}`;
  const [pagination, setPagination] = useState(null);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const page = active && pagination?.key === pageKey ? pagination.page : 1;
  // A refresh (attempt) re-fetches the same view; its current rows stay on
  // screen until the new ones arrive, so a live refresh does not flash.
  const viewKey = `${pageKey}:${page}`;
  const requestKey = `${viewKey}:${attempt}`;

  useEffect(() => {
    if (!user?.id) return;
    let current = true;
    const params = JSON.parse(filters);
    const requests = [
      publicationsApi.list({ ...params, page: publicationActive ? page : 1, per_page: publicationPageSize }),
      proposalsApi.outputRecords({ ...params, ...(active && !publicationActive ? { track, page } : {}) }),
    ];
    Promise.allSettled(requests).then(([publications, otherOutputs]) => {
      if (current) setResult({ key: requestKey, viewKey, publications, otherOutputs });
    });
    return () => { current = false; };
  }, [user?.id, requestKey, filters, page, active, publicationActive, publicationPageSize, track]);

  const current = result?.viewKey === viewKey ? result : null;
  const selected = publicationActive ? current?.publications : current?.otherOutputs;
  const data = selected?.value?.data;
  return {
    counts: { ...current?.otherOutputs?.value?.data?.counts, publication: current?.publications?.value?.data?.meta?.total },
    rows: data?.data || [],
    total: data?.meta?.total,
    lastPage: data?.meta?.last_page || 1,
    error: selected?.status === 'rejected' ? selected.reason?.response?.data?.error || 'Failed to load research outputs.' : undefined,
    loading: Boolean(user?.id) && !current,
    page,
    setPage: next => setPagination({ key: pageKey, page: next }),
    publicationRowsPerPage,
    setPublicationRowsPerPage: size => {
      setPagination(null);
      setPublicationRowsPerPage(size);
    },
    refetch: () => setAttempt(value => value + 1),
  };
}
