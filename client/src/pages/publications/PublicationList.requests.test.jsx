import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import PublicationList from './PublicationList.jsx';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../api/axios.js', () => ({ default: { get } }));
vi.mock('../../components/certificates/RequestCertificateModal.jsx', () => ({ default: () => null }));
vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { role: 'faculty', instructor_id: 1 } }),
}));

beforeEach(() => get.mockReset());

it('paginates publications past 100 records and resets when the search changes', async () => {
  const publications = Array.from({ length: 101 }, (_, index) => ({
    id: index + 1,
    title: `Publication ${index + 1}`,
    instructor_id: 1,
    publication_type: 'journal_article',
    publication_status: 'published',
  }));
  get.mockImplementation(async (url, { params } = {}) => {
    if (url !== '/publications') return { data: { data: [] } };
    const { page, per_page, search } = params;
    const matching = search ? publications.filter(publication => publication.title === search) : publications;
    const offset = (page - 1) * per_page;
    return { data: {
      data: matching.slice(offset, offset + per_page),
      meta: { page, per_page, total: matching.length, last_page: Math.ceil(matching.length / per_page) },
    } };
  });

  render(<MemoryRouter><PublicationList /></MemoryRouter>);
  expect(await screen.findByText('Page 1 of 5')).toBeInTheDocument();
  const pageSize = screen.getByLabelText('Rows per page');
  expect(pageSize).toHaveValue('25');
  expect(screen.queryByText('Publication 26')).not.toBeInTheDocument();

  fireEvent.change(pageSize, { target: { value: '100' } });
  expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Next page'));
  expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
  expect(screen.getByText('Publication 101')).toBeInTheDocument();
  expect(screen.getByLabelText('Next page')).toBeDisabled();

  fireEvent.change(screen.getByPlaceholderText('Search publications...'), { target: { value: 'Publication 1' } });
  expect(await screen.findByText('Publication 1')).toBeInTheDocument();
  expect(screen.queryByLabelText('Pagination')).not.toBeInTheDocument();
  expect(get).toHaveBeenCalledWith('/publications', expect.objectContaining({
    params: { page: 1, per_page: 100, search: 'Publication 1' },
  }));
});

it('keeps current publications when an old result arrives after a search', async () => {
  let finishOld;
  let oldSignal;
  get.mockImplementation((url, { params, signal } = {}) => {
    if (url !== '/publications') return Promise.resolve({ data: { data: [] } });
    if (!params.search) {
      oldSignal = signal;
      return new Promise(resolve => { finishOld = resolve; });
    }
    return Promise.resolve({ data: { data: [{ id: 2, title: 'Current publication' }] } });
  });

  render(<MemoryRouter><PublicationList /></MemoryRouter>);
  fireEvent.change(screen.getByPlaceholderText('Search publications...'), { target: { value: 'current' } });
  expect(await screen.findByRole('button', { name: 'Current publication' })).toBeInTheDocument();
  expect(oldSignal.aborted).toBe(true);

  await act(async () => finishOld({ data: { data: [{ id: 3, title: 'Old publication' }] } }));
  expect(screen.getByRole('button', { name: 'Current publication' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Old publication' })).toBeNull();
});

it('keeps current co-author options when an earlier search responds late', async () => {
  let finishOld;
  let oldSignal;
  get.mockImplementation((url, { params, signal } = {}) => {
    if (url !== '/faculty') return Promise.resolve({ data: { data: [] } });
    if (!params.search) {
      oldSignal = signal;
      return new Promise(resolve => { finishOld = resolve; });
    }
    return Promise.resolve({ data: { data: [{ id: 2, first_name: 'Current', last_name: 'Researcher' }] } });
  });

  render(<MemoryRouter><PublicationList /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Add Publication' }));
  const picker = screen.getByPlaceholderText(/Select or search faculty/);
  fireEvent.focus(picker);
  await waitFor(() => expect(finishOld).toBeDefined());
  fireEvent.change(picker, { target: { value: 'current' } });
  expect(await screen.findByRole('button', { name: 'Current Researcher' })).toBeInTheDocument();
  expect(oldSignal.aborted).toBe(true);

  await act(async () => finishOld({ data: { data: [{ id: 3, first_name: 'Old', last_name: 'Researcher' }] } }));
  expect(screen.getByRole('button', { name: 'Current Researcher' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Old Researcher' })).toBeNull();
});
