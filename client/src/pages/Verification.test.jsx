import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Verification from './Verification.jsx';

const { mockUseFetch, mockDecide } = vi.hoisted(() => ({
  mockUseFetch: vi.fn(),
  mockDecide: vi.fn(),
}));

vi.mock('../hooks/useFetch.js', () => ({ useFetch: mockUseFetch }));
vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { id: 1, role: 'admin', instructor_id: 99 } }),
}));
vi.mock('../api/verificationsApi', () => ({
  verificationsApi: { decide: mockDecide },
}));

const rows = [
  {
    id: 10,
    record_type: 'publication',
    title: 'Pending publication',
    first_name: 'Daniel',
    last_name: 'Amida',
    department: 'CBA',
    record_date: '2026-08-15',
    updated_at: '2026-10-09T00:00:00Z',
    verification_status: 'for_verification',
    instructor_id: 57,
    link: '/publications',
  },
  {
    id: 11,
    record_type: 'tech_transfer',
    title: 'Returned transfer',
    first_name: 'Greg',
    last_name: 'Campos',
    department: 'Engineering',
    record_date: '2026-07-03',
    updated_at: '2026-10-01T00:00:00Z',
    verification_status: 'returned',
    verification_remarks: 'Attach the signed agreement.',
    instructor_id: 38,
    link: '/tech-transfer',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockUseFetch.mockImplementation((url, params) => {
    if (url === '/verifications/counts') {
      return {
        data: { all: 2, for_verification: 1, returned: 1, verified: 0 },
        loading: false,
        error: null,
        refetch: vi.fn(),
      };
    }
    return {
      data: { data: rows, meta: { page: 1, last_page: 1, total: 2 } },
      loading: false,
      error: null,
      refetch: vi.fn(),
      params,
    };
  });
});

function renderPage() {
  return render(<MemoryRouter><Verification /></MemoryRouter>);
}

describe('Verification page workflow', () => {
  it('opens on the pending queue and uses a record-neutral date label', () => {
    renderPage();

    expect(mockUseFetch).toHaveBeenCalledWith('/verifications', expect.objectContaining({
      status: 'for_verification',
    }));
    expect(screen.getByRole('columnheader', { name: 'Record date' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All\s*2/ })).toBeInTheDocument();
  });

  it('does not offer Verify for returned records', () => {
    renderPage();

    const returnedRow = screen.getByText('Returned transfer').closest('tr');
    expect(within(returnedRow).queryByRole('button', { name: 'Verify' })).not.toBeInTheDocument();
    expect(within(returnedRow).getByText('Awaiting faculty correction')).toBeInTheDocument();
  });

  it('requires evidence-review confirmation before verification', () => {
    renderPage();

    const pendingRow = screen.getByText('Pending publication').closest('tr');
    expect(within(pendingRow).getByRole('link', { name: 'Review Evidence' })).not.toHaveAttribute('target');
    fireEvent.click(within(pendingRow).getByRole('button', { name: 'Verify' }));

    const dialog = screen.getByRole('dialog');
    const confirmButton = within(dialog).getByRole('button', { name: 'Verify' });
    expect(confirmButton).toBeDisabled();
    expect(within(dialog).getByRole('link', { name: /Open source module to review evidence/ }))
      .toHaveAttribute('href', '/publications');
    expect(within(dialog).getByRole('link', { name: /Open source module to review evidence/ }))
      .not.toHaveAttribute('target');

    fireEvent.click(within(dialog).getByRole('checkbox', {
      name: 'I reviewed the source record and its available supporting evidence.',
    }));
    expect(confirmButton).toBeEnabled();
  });
});
