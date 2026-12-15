import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { vi } from 'vitest';
import { ConfirmProvider } from '../../components/ui/ConfirmDialog.jsx';
import ProposalCreate from './ProposalCreate.jsx';

const updateDraftForm = vi.hoisted(() => vi.fn());
vi.mock('../../api/proposalsApi.js', () => ({ proposalsApi: {
  updateDraftForm,
  presenters: () => Promise.resolve({ data: {} }),
} }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({}) }));
vi.mock('../../hooks/useOrgUnits.js', () => ({ useOrgUnits: () => ({ campusNames: [], schoolNames: [] }) }));
vi.mock('../../hooks/useFormOptions.js', () => ({ useFormOptions: () => ({ lists: {} }) }));
vi.mock('../../hooks/useDuplicateCheck.js', () => ({ useDuplicateCheck: () => ({ duplicates: [], checking: false }) }));
vi.mock('../../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn() }), useOptionalToast: () => null }));

it('completes a saved Short Form using the original In-House Review form', async () => {
  updateDraftForm.mockResolvedValue({ data: { id: 42 } });
  const draftData = {
    proposal: { id: 42, submission_type: 'complete_paper', title: 'Coastal monitoring', quarter: 3, venue: 'EVSU' },
    missing_fields: ['quarter', 'presenter_details', 'type_of_research'],
    documents: [{ id: 1, doc_type: 'complete_paper', file_name: 'study.pdf' }],
    presenter_entries: [{ name: 'Alex Santos', time_spent_percent: 50 }],
  };
  const router = createMemoryRouter([
    { path: '/research/42/edit', element: <ProposalCreate draftType="complete_paper" draftData={draftData} /> },
    { path: '/research/42', element: <h1>Saved research</h1> },
  ], { initialEntries: ['/research/42/edit'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  expect(screen.getByRole('heading', { name: 'EVSU In-House Review Submission' })).toBeInTheDocument();
  // A long list starts folded to its count.
  fireEvent.click(screen.getByRole('button', { name: /Show list/ }));
  expect(screen.getByText('Select the type of research.')).toBeInTheDocument();
  expect(screen.getByText('Select the cycle year.')).toBeInTheDocument();
  expect(screen.queryByText('Select the quarter.')).not.toBeInTheDocument();
  expect(screen.queryByText('Presenter #1: Time spent in R&D')).not.toBeInTheDocument();
  expect(screen.getByText('study.pdf')).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Quarter' })).toHaveValue('3');
  fireEvent.change(screen.getByRole('combobox', { name: 'Cycle Year' }), { target: { value: '2026' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Host' }), { target: { value: 'RMEO' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

  expect(await screen.findByRole('heading', { name: 'Saved research' })).toBeInTheDocument();
  const [id, payload] = updateDraftForm.mock.calls[0];
  expect(id).toBe(42);
  expect(payload.get('cycle_year')).toBe('2026');
  expect(payload.get('quarter')).toBe('3');
  expect(payload.get('host')).toBe('RMEO');
  expect(payload.get('venue')).toBe('EVSU');
  expect(JSON.parse(payload.get('presenter_entries'))[0]).toMatchObject({ name: 'Alex Santos', timeSpent: '50%' });
  expect(payload.getAll('documents')).toEqual([]);
});

it('updates the list of missing details as the form is filled in', () => {
  const draftData = {
    proposal: { id: 43, submission_type: 'complete_paper', title: 'Pond sensors', quarter: 1 },
    missing_fields: ['quarter'],
    documents: [{ id: 1, doc_type: 'complete_paper', file_name: 'paper.pdf' }],
    presenter_entries: [],
  };
  const router = createMemoryRouter([
    { path: '/research/43/edit', element: <ProposalCreate draftType="complete_paper" draftData={draftData} /> },
  ], { initialEntries: ['/research/43/edit'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  expect(screen.getByText(/^\d+ details still needed before you can submit$/)).toBeInTheDocument();
  // A long list starts folded to its count, and opens on request.
  expect(screen.queryByText('Select the cycle year.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Show list/ }));
  expect(screen.getByText('Select the cycle year.')).toBeInTheDocument();
  // Not flagged by the last save, but empty on the form, so listed too.
  expect(screen.getByText('Select the type of research.')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Cycle Year' }), { target: { value: '2027' } });
  expect(screen.queryByText('Select the cycle year.')).not.toBeInTheDocument();
  expect(screen.getByText('Select the type of research.')).toBeInTheDocument();
});
