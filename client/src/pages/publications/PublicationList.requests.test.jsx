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
