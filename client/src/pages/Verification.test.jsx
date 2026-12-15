import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Verification from './Verification.jsx';

const { mockUseFetch, mockDecide, mockExport, mockSaveBlob, mockVerifyAll } = vi.hoisted(() => ({
  mockUseFetch: vi.fn(),
  mockDecide: vi.fn(),
  mockExport: vi.fn(),
  mockSaveBlob: vi.fn(),
  mockVerifyAll: vi.fn(),
}));

vi.mock('../hooks/useFetch.js', () => ({ useFetch: mockUseFetch }));
vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { id: 1, role: 'admin', instructor_id: 99 } }),
}));
vi.mock('../api/verificationsApi', () => ({
  verificationsApi: { decide: mockDecide, exportAccomplishments: mockExport, verifyAll: mockVerifyAll },
}));
vi.mock('../utils/download.js', () => ({
  saveBlobResponse: mockSaveBlob,
  todayStamp: () => '2026-12-12',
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

/** How many records the mocked table reports in total. */
let listTotal = 2;

beforeEach(() => {
  vi.clearAllMocks();
  listTotal = 2;
  mockUseFetch.mockImplementation((url, params) => {
    if (url === '/verifications/publication/10') {
      return {
        data: { title: 'Pending publication', verification_status: 'for_verification', journal_name: 'EVSU Journal', documents: [] },
        loading: false,
        error: null,
        refetch: vi.fn(),
      };
    }
    if (url === '/verifications/counts') {
      return {
        data: { all: 2, for_verification: 1, returned: 1, verified: 0 },
        loading: false,
        error: null,
        refetch: vi.fn(),
      };
    }
    return {
      data: { data: rows, meta: {
        page: params?.page ?? 1, per_page: params?.per_page,
        last_page: Math.max(1, Math.ceil(listTotal / (params?.per_page || 25))), total: listTotal,
      } },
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
  it('hides the pagination footer at 25 records or fewer', () => {
    listTotal = 25;
    renderPage();
    expect(screen.queryByRole('combobox', { name: 'Rows per page' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('pages past 100 records even at 100 rows per page', () => {
    listTotal = 130;
    renderPage();
    expect(screen.getByText('Page 1 of 6')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '100' } });
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
  });

  it('lets the reviewer choose how many rows a page shows', () => {
    listTotal = 40;
    renderPage();
    // The table's request (the other /verifications call is Verify All's waiting count, which has no page).
    const lastList = () => mockUseFetch.mock.calls.filter(([url, params]) => url === '/verifications' && params?.page).at(-1)[1];
    expect(lastList()).toMatchObject({ page: 1, per_page: 25 });

    const perPage = screen.getByRole('combobox', { name: 'Rows per page' });
    expect(within(perPage).getAllByRole('option').map(o => o.textContent)).toEqual(['25', '50', '100']);
    fireEvent.change(perPage, { target: { value: '50' } });

    expect(lastList()).toMatchObject({ page: 1, per_page: 50 });
    // 40 records fit one page of 50: the footer stays, the page buttons go.
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();
  });

  it('has no Excel import on this page', () => {
    renderPage();
    expect(screen.queryByRole('button', { name: 'Import Excel' })).not.toBeInTheDocument();
  });

  it('verifies every waiting record after the reviewer confirms, and reports skipped ones', async () => {
    mockVerifyAll.mockResolvedValue({ data: { verified: 1, skipped: [
      { type: 'publication', id: 6, title: 'My Own Paper', reason: 'You cannot verify a record you are an author of.' },
    ], remaining: 1 } });
    renderPage();

    const button = screen.getByRole('button', { name: /Verify All/ });
    expect(button).toHaveTextContent('2');
    fireEvent.click(button);
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: /Verify 2 records/ });
    expect(confirm).toBeDisabled();

    fireEvent.click(within(dialog).getByRole('checkbox'));
    fireEvent.click(confirm);

    expect(mockVerifyAll).toHaveBeenCalledWith({ type: undefined, search: undefined });
    expect(await screen.findByText(/Verified 1 record\. Skipped 1: "My Own Paper"/)).toBeInTheDocument();
  });

  it('exports the selected status, type, and submitted search as Excel', async () => {
    const response = { data: new Blob() };
    mockExport.mockResolvedValue(response);
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Verified' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Record type' }), { target: { value: 'publication' } });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: ' Amida ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.click(screen.getByRole('button', { name: 'Export Excel' }));

    expect(mockExport).toHaveBeenCalledWith({ status: 'verified', type: 'publication', search: 'Amida' });
    await waitFor(() => expect(mockSaveBlob).toHaveBeenCalledWith(response, 'research-accomplishments-2026-12-12.xlsx'));
  });

  it('opens on the pending queue and uses a record-neutral date label', () => {
    renderPage();

    expect(mockUseFetch).toHaveBeenCalledWith('/verifications', expect.objectContaining({
      status: 'for_verification',
    }));
    expect(screen.getByRole('columnheader', { name: 'Record date' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^All\s*2/ })).toBeInTheDocument();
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

  it('opens the selected record\'s evidence in a modal and decides from there', () => {
    renderPage();

    const pendingRow = screen.getByText('Pending publication').closest('tr');
    fireEvent.click(within(pendingRow).getByRole('button', { name: 'Review Evidence' }));

    expect(mockUseFetch).toHaveBeenCalledWith('/verifications/publication/10');
    const dialog = screen.getByRole('dialog', { name: 'Review evidence: Pending publication' });
    expect(within(dialog).getByText('EVSU Journal')).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Verify' }));
    expect(screen.getByRole('dialog', { name: 'Verify record' })).toBeInTheDocument();
  });
});
