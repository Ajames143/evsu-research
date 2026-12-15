import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Verification from './Verification.jsx';

const { mockUseFetch, mockUnverify, auth, refetches } = vi.hoisted(() => ({
  mockUseFetch: vi.fn(),
  mockUnverify: vi.fn(),
  auth: { user: { id: 1, role: 'admin', instructor_id: 99 } },
  refetches: {},
}));

vi.mock('../hooks/useFetch.js', () => ({ useFetch: mockUseFetch }));
vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => auth }));
vi.mock('../api/verificationsApi', () => ({
  verificationsApi: { unverify: mockUnverify, decide: vi.fn(), exportAccomplishments: vi.fn(), verifyAll: vi.fn() },
}));

const row = (over) => ({
  record_type: 'publication', first_name: 'Ana', last_name: 'Cruz', department: 'CBA',
  record_date: '2026-08-15', updated_at: '2026-10-09T00:00:00Z', instructor_id: 57, link: '/publications', ...over,
});
const rows = [
  row({ id: 20, title: 'Verified paper', verification_status: 'verified', verified_at: '2026-10-10T00:00:00Z' }),
  row({ id: 21, title: 'Waiting paper', verification_status: 'for_verification' }),
  row({ id: 22, title: 'Returned paper', verification_status: 'returned' }),
];

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = { id: 1, role: 'admin', instructor_id: 99 };
  refetches.list = vi.fn();
  refetches.counts = vi.fn();
  mockUseFetch.mockImplementation((url, params) => {
    if (url === '/verifications/counts') {
      return { data: { all: 3, for_verification: 1, returned: 1, verified: 1 }, loading: false, error: null, refetch: refetches.counts };
    }
    // The Verify All probe asks for one waiting row; the table asks for a page.
    const isTable = params?.per_page !== 1;
    return {
      data: { data: rows, meta: { page: 1, per_page: 25, last_page: 1, total: rows.length } },
      loading: false, error: null, refetch: isTable ? refetches.list : vi.fn(),
    };
  });
});

const renderPage = () => render(
  <MemoryRouter initialEntries={['/verification?status=all&type=publication']}><Verification /></MemoryRouter>,
);
const rowOf = title => within(screen.getByRole('table')).getByText(title).closest('tr');

describe('Mark as Unverified', () => {
  it('appears for admins on verified records only', () => {
    renderPage();
    expect(within(rowOf('Verified paper')).getByRole('button', { name: /mark as unverified/i })).toBeInTheDocument();
    expect(within(rowOf('Waiting paper')).queryByRole('button', { name: /mark as unverified/i })).toBeNull();
    expect(within(rowOf('Returned paper')).queryByRole('button', { name: /mark as unverified/i })).toBeNull();
  });

  it.each(['staff', 'monitoring_viewer'])('is hidden from %s', (role) => {
    auth.user = { id: 2, role, instructor_id: null };
    renderPage();
    expect(screen.queryByRole('button', { name: /mark as unverified/i })).toBeNull();
  });

  it('asks for confirmation, and cancelling saves nothing', () => {
    renderPage();
    fireEvent.click(within(rowOf('Verified paper')).getByRole('button', { name: /mark as unverified/i }));
    expect(screen.getByText('Mark as unverified?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockUnverify).not.toHaveBeenCalled();
  });

  it('saves after confirmation and refreshes the list and counts in the background, keeping the filters', async () => {
    mockUnverify.mockResolvedValue({ data: { message: 'Record marked as unverified.' } });
    renderPage();
    fireEvent.click(within(rowOf('Verified paper')).getByRole('button', { name: /mark as unverified/i }));
    const dialog = screen.getByText('Mark as unverified?').closest('[role="dialog"]') ?? document.body;
    fireEvent.click(within(dialog).getAllByRole('button', { name: /mark as unverified/i }).at(-1));

    await waitFor(() => expect(mockUnverify).toHaveBeenCalledWith('publication', 20));
    await screen.findByText('Record marked as unverified.');
    expect(refetches.list).toHaveBeenCalledTimes(1);
    expect(refetches.counts).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Mark as unverified?')).toBeNull();
    // Same filters: the table was never re-requested with other params.
    const tableCalls = mockUseFetch.mock.calls.filter(([url, p]) => url === '/verifications' && p?.per_page !== 1);
    expect(tableCalls.every(([, p]) => p.status === 'all' && p.type === 'publication')).toBe(true);
  });

  it('keeps the record Verified and shows the error when saving fails', async () => {
    mockUnverify.mockRejectedValue({ response: { data: { error: 'This record changed. Refresh the list and try again.' } } });
    renderPage();
    fireEvent.click(within(rowOf('Verified paper')).getByRole('button', { name: /mark as unverified/i }));
    const dialog = screen.getByText('Mark as unverified?').closest('[role="dialog"]') ?? document.body;
    fireEvent.click(within(dialog).getAllByRole('button', { name: /mark as unverified/i }).at(-1));

    expect(await screen.findByRole('alert')).toHaveTextContent('This record changed.');
    expect(refetches.list).not.toHaveBeenCalled();
    expect(refetches.counts).not.toHaveBeenCalled();
    expect(within(rowOf('Verified paper')).getByText('Verified')).toBeInTheDocument();
  });
});

describe('own records of a linked admin login', () => {
  it('hides Verify and Return on records of the faculty profile the login is linked to', () => {
    auth.user = { id: 46, role: 'admin', instructor_id: null, linked_faculty_id: 57 };
    renderPage();
    // The fixtures' instructor_id is 57: every row is this person's own.
    const waiting = rowOf('Waiting paper');
    expect(within(waiting).getByText('Your record')).toBeInTheDocument();
    expect(within(waiting).queryByRole('button', { name: /verify/i })).toBeNull();
  });
});
