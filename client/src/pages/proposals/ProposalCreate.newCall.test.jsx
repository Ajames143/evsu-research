import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../components/ui/ConfirmDialog.jsx';
import ProposalCreate from './ProposalCreate.jsx';

vi.mock('../../api/proposalsApi.js', () => ({ proposalsApi: { presenters: () => Promise.resolve({ data: {} }) } }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({}) }));
vi.mock('../../hooks/useOpenCalls.js', () => ({
  useOpenCalls: () => ({
    windows: [
      { id: 9, submission_type: 'proposal', cycle_year: 2026, quarter: 1, activity_start: '2026-12-21', activity_end: '2026-12-22', deadline_date: '2026-12-18' },
      { id: 10, submission_type: 'complete_paper', cycle_year: 2027, quarter: 1, activity_start: '2027-01-27', activity_end: '2027-01-28', deadline_date: '2027-01-15' },
    ],
    today: '2026-12-14', loading: false, error: null, hasOpenCall: true, refetch: vi.fn(),
  }),
}));
vi.mock('../../hooks/useOrgUnits.js', () => ({ useOrgUnits: () => ({ campusNames: [], schoolNames: [] }) }));
vi.mock('../../hooks/useFormOptions.js', () => ({ useFormOptions: () => ({ lists: {} }) }));
vi.mock('../../hooks/useDuplicateCheck.js', () => ({ useDuplicateCheck: () => ({ duplicates: [], checking: false }) }));
vi.mock('../../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn() }), useOptionalToast: () => null }));

it('shows the cycle year and quarter of the call a new proposal is filed against, fixed', () => {
  const router = createMemoryRouter([
    { path: '/research/create', element: <ProposalCreate /> },
  ], { initialEntries: ['/research/create?type=proposal&cycle_year=2026&quarter=1'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  expect(screen.getByRole('heading', { name: 'EVSU R&D Proposal Submission' })).toBeInTheDocument();
  const year = screen.getByRole('combobox', { name: 'Cycle Year' });
  const quarter = screen.getByRole('combobox', { name: 'Quarter' });
  expect(year).toHaveValue('2026');
  expect(quarter).toHaveValue('1');
  expect(year).toBeDisabled();
  expect(quarter).toBeDisabled();
  expect(screen.getByText(/^Set by the call you are submitting to./)).toBeInTheDocument();
});

it('does the same on the In-House Review Submission', () => {
  const router = createMemoryRouter([
    { path: '/research/create', element: <ProposalCreate /> },
  ], { initialEntries: ['/research/create?type=complete_paper&cycle_year=2027&quarter=1'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  expect(screen.getByRole('heading', { name: 'EVSU In-House Review Submission' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Cycle Year' })).toHaveValue('2027');
  expect(screen.getByRole('combobox', { name: 'Quarter' })).toHaveValue('1');
  expect(screen.getByRole('combobox', { name: 'Quarter' })).toBeDisabled();
  // Two calls are open, so the other cycle is one Change call away.
  expect(screen.getByText(/To file under another cycle, use Change call./)).toBeInTheDocument();
});
