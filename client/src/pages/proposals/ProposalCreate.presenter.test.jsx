import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../components/ui/ConfirmDialog.jsx';
import ProposalCreate from './ProposalCreate.jsx';

vi.mock('../../api/proposalsApi.js', () => ({ proposalsApi: {
  updateDraftForm: vi.fn(),
  presenters: () => Promise.resolve({ data: { presenters: [
    { id: 7, name: 'Catindoy, Catherine B.', campus: 'Tanauan', college: 'Engineering' },
  ] } }),
} }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({}) }));
vi.mock('../../hooks/useOrgUnits.js', () => ({ useOrgUnits: () => ({ campusNames: ['Tanauan'], schoolNames: ['Engineering'] }) }));
vi.mock('../../hooks/useFormOptions.js', () => ({ useFormOptions: () => ({ lists: {} }) }));
vi.mock('../../hooks/useDuplicateCheck.js', () => ({ useDuplicateCheck: () => ({ duplicates: [], checking: false }) }));
vi.mock('../../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn() }), useOptionalToast: () => null }));

it('drops "Enter the presenter\'s name" once a proposal presenter is chosen', async () => {
  const draftData = {
    proposal: { id: 50, submission_type: 'proposal', title: 'Water sensors', cycle_year: 2026, quarter: 1,
      presenter_campus: 'Tanauan', presenter_college: 'Engineering' },
    missing_fields: ['presenter_name'],
    documents: [{ id: 1, doc_type: 'proposal', file_name: 'proposal.pdf' }],
    presenter_entries: [],
  };
  const router = createMemoryRouter([
    { path: '/research/50/edit', element: <ProposalCreate draftType="proposal" draftData={draftData} /> },
  ], { initialEntries: ['/research/50/edit'] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);

  expect(screen.getByText("Enter the presenter's name.")).toBeInTheDocument();
  await screen.findByRole('option', { name: 'Catindoy, Catherine B.', hidden: true });
  const select = screen.getAllByRole('combobox', { hidden: true }).find(el => el.querySelector('option[value="Catindoy, Catherine B."]'));
  fireEvent.change(select, { target: { value: 'Catindoy, Catherine B.' } });

  expect(screen.queryByText("Enter the presenter's name.")).not.toBeInTheDocument();
});

it('names the author as presenter on a new form, and keeps a presenter already chosen', async () => {
  const { proposalsApi } = await import('../../api/proposalsApi.js');
  proposalsApi.presenters = () => Promise.resolve({ data: {
    presenters: [{ id: 7, name: 'Catindoy, Catherine B.', faculty_id: 52 }, { id: 8, name: 'Badajos, Jude M.', faculty_id: 53 }],
    own: { faculty_id: 52, name: 'Catherine B. Catindoy', presenter_name: 'Catindoy, Catherine B.', campus: 'Tanauan', college: 'Engineering' },
  } });
  const open = draftData => {
    const router = createMemoryRouter([
      { path: '/new', element: <ProposalCreate draftType="proposal" draftData={draftData} /> },
    ], { initialEntries: ['/new'] });
    return render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);
  };
  const presenterSelect = () => screen.getAllByRole('combobox', { hidden: true })
    .find(el => el.querySelector('option[value="Badajos, Jude M."]'));

  const { unmount } = open(undefined);
  await waitFor(() => expect(presenterSelect()).toHaveValue('Catindoy, Catherine B.'));
  unmount();

  open({ proposal: { id: 61, submission_type: 'proposal', title: 'Kept', presenter_name: 'Badajos, Jude M.' }, missing_fields: [], documents: [], presenter_entries: [] });
  await waitFor(() => expect(presenterSelect()).toBeTruthy());
  expect(presenterSelect()).toHaveValue('Badajos, Jude M.');
});
