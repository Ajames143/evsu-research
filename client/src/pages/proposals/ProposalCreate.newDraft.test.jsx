import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../components/ui/ConfirmDialog.jsx';
import ProposalCreate from './ProposalCreate.jsx';

const create = vi.hoisted(() => vi.fn());
vi.mock('../../api/proposalsApi.js', () => ({ proposalsApi: { create, presenters: () => Promise.resolve({ data: {} }) } }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({}) }));
vi.mock('../../hooks/useOrgUnits.js', () => ({ useOrgUnits: () => ({ campusNames: [], schoolNames: [] }) }));
vi.mock('../../hooks/useFormOptions.js', () => ({ useFormOptions: () => ({ lists: {} }) }));
vi.mock('../../hooks/useDuplicateCheck.js', () => ({ useDuplicateCheck: () => ({ duplicates: [], checking: false }) }));
vi.mock('../../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn() }), useOptionalToast: () => null }));

it('lets a new In-House Review draft be given its cycle year and quarter', async () => {
  create.mockResolvedValue({ data: { id: 77 } });
  const router = createMemoryRouter([
    { path: '/research/hub', element: <ProposalCreate draftType="complete_paper" /> },
    { path: '/research/77', element: <h1>Saved draft</h1> },
  ], { initialEntries: ['/research/hub'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  const year = screen.getByRole('combobox', { name: 'Cycle Year' });
  const quarter = screen.getByRole('combobox', { name: 'Quarter' });
  expect(year).toHaveValue('');
  expect(quarter).toHaveValue('');
  expect(year).toBeEnabled();
  fireEvent.change(year, { target: { value: '2024' } });
  fireEvent.change(quarter, { target: { value: '2' } });
  fireEvent.change(screen.getByPlaceholderText('Enter the full title of your research'), { target: { value: 'Old paper' } });
  fireEvent.click(screen.getByRole('button', { name: /Save as Draft/ }));

  await waitFor(() => expect(create).toHaveBeenCalled());
  const payload = create.mock.calls[0][0];
  expect(payload.get('cycle_year')).toBe('2024');
  expect(payload.get('quarter')).toBe('2');
  expect(payload.get('action')).toBe('draft');
});

it('checks each Review your draft item once it is filled in', async () => {
  const router = createMemoryRouter([
    { path: '/research/hub', element: <ProposalCreate draftType="complete_paper" /> },
  ], { initialEntries: ['/research/hub'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  fireEvent.change(screen.getByPlaceholderText('Enter the full title of your research'), { target: { value: 'Pedal generator' } });
  fireEvent.click(screen.getByRole('button', { name: /Review draft/ }));

  const summary = screen.getByRole('region', { name: 'Submission summary' });
  const item = label => within(summary).getByText(label).closest('dt');
  expect(within(item('Research title')).getByRole('img', { name: 'Filled in' })).toBeInTheDocument();
  expect(within(item('Submission type')).getByRole('img', { name: 'Filled in' })).toBeInTheDocument();
  expect(within(item('Research files')).getByRole('img', { name: 'Not filled in yet' })).toBeInTheDocument();
  expect(within(summary).getByText('No files attached')).toBeInTheDocument();
});

it('lists the co-authors in the summary only once one is selected', async () => {
  const open = draftData => {
    const router = createMemoryRouter([
      { path: '/edit', element: <ProposalCreate draftType="complete_paper" draftData={draftData} /> },
    ], { initialEntries: ['/edit'] });
    return render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);
  };
  const base = { proposal: { id: 70, submission_type: 'complete_paper', title: 'Pedal generator' }, documents: [], presenter_entries: [] };

  const { unmount } = open({ ...base, co_author_entries: [{ name: 'Jude Michael Badajos' }] });
  fireEvent.click(screen.getByRole('button', { name: /Review draft/ }));
  let summary = screen.getByRole('region', { name: 'Submission summary' });
  expect(within(summary).getByText('Co-author(s)')).toBeInTheDocument();
  expect(within(summary).getByText('Jude Michael Badajos')).toBeInTheDocument();
  unmount();

  open(base);
  fireEvent.click(screen.getByRole('button', { name: /Review draft/ }));
  summary = screen.getByRole('region', { name: 'Submission summary' });
  expect(within(summary).queryByText('Co-author(s)')).not.toBeInTheDocument();
});

it('asks a co-author\'s DOST Survey questions only once that co-author is selected or named', () => {
  const router = createMemoryRouter([
    { path: '/research/hub', element: <ProposalCreate draftType="complete_paper" /> },
  ], { initialEntries: ['/research/hub'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  const question = /Co-Author 1 \(If not one of the Presenter\/s\): Highest Qualifications/;
  expect(screen.queryByText(question)).not.toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText('Enter an external or unlisted co-author name'), { target: { value: 'Santos, Ana B.' } });
  expect(screen.getByText(question)).toBeInTheDocument();
});
