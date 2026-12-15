import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { ConfirmProvider } from '../../components/ui/ConfirmDialog.jsx';
import ProposalCreate from './ProposalCreate.jsx';

const PRESENTER = 'Catindoy, Catherine B.';
vi.mock('../../api/proposalsApi.js', () => ({ proposalsApi: {
  updateDraftForm: vi.fn(),
  presenters: () => Promise.resolve({ data: { presenters: [{ id: 7, name: 'Catindoy, Catherine B.' }] } }),
} }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({}) }));
vi.mock('../../hooks/useOrgUnits.js', () => ({ useOrgUnits: () => ({ campusNames: ['Tanauan'], schoolNames: ['Engineering'] }) }));
vi.mock('../../hooks/useFormOptions.js', () => ({ useFormOptions: () => ({ lists: {
  type_of_research: [{ id: 1, label: 'Basic Research' }],
  socioeconomic_objective: [{ id: 2, label: 'Energy' }],
  cluster: [{ id: 3, label: 'Engineering Cluster' }],
} }) }));
vi.mock('../../hooks/useDuplicateCheck.js', () => ({ useDuplicateCheck: () => ({ duplicates: [], checking: false }) }));
vi.mock('../../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn() }), useOptionalToast: () => null }));

const pdf = name => new File(['%PDF'], name, { type: 'application/pdf' });
const selectWith = (container, value) => [...container.querySelectorAll('select')]
  .find(el => [...el.options].some(o => o.value === value));
const pick = (container, value) => fireEvent.change(selectWith(container, value), { target: { value } });
const radio = (container, name) => fireEvent.click(container.querySelector(`input[type="radio"][name="${name}"]`));
const allFilled = () => screen.findByText(/All required details are filled in/);

function open(draftType, draftData) {
  const router = createMemoryRouter([
    { path: '/edit', element: <ProposalCreate draftType={draftType} draftData={draftData} /> },
  ], { initialEntries: ['/edit'] });
  return render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);
}

it('clears every R&D Proposal item from the list as it is filled in', async () => {
  const { container } = open('proposal', {
    proposal: { id: 60, submission_type: 'proposal', title: '' },
    missing_fields: ['quarter', 'title', 'presenter_name', 'presenter_campus', 'presenter_college', 'documents', 'endorsement'],
    documents: [], presenter_entries: [],
  });
  await waitFor(() => expect(selectWith(container, PRESENTER)).toBeTruthy());

  fireEvent.change(screen.getByRole('combobox', { name: 'Cycle Year' }), { target: { value: '2026' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Quarter' }), { target: { value: '1' } });
  fireEvent.change(screen.getByPlaceholderText('Enter the full title of your research'), { target: { value: 'Water sensors' } });
  pick(container, PRESENTER);
  pick(container, 'Tanauan');
  pick(container, 'Engineering');
  fireEvent.change(container.querySelector('input[type="file"][multiple]'), { target: { files: [pdf('proposal.pdf')] } });
  fireEvent.change(container.querySelector('input[type="file"]:not([multiple])'), { target: { files: [pdf('endorsement.pdf')] } });

  expect(await allFilled()).toBeInTheDocument();
});

it('clears every In-House Review item from the list as it is filled in', async () => {
  const { container } = open('complete_paper', {
    proposal: { id: 61, submission_type: 'complete_paper', title: 'Pedal generator' },
    missing_fields: ['quarter', 'presenter_name', 'presenter_campus', 'presenter_college', 'documents', 'study_dates',
      'study_status', 'type_of_research', 'socioeconomic_objective', 'urdea_agenda', 'cluster', 'presenter_details'],
    documents: [], presenter_entries: [],
  });
  await waitFor(() => expect(selectWith(container, PRESENTER)).toBeTruthy());

  fireEvent.change(screen.getByRole('combobox', { name: 'Cycle Year' }), { target: { value: '2026' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Quarter' }), { target: { value: '2' } });
  pick(container, PRESENTER);
  pick(container, 'Tanauan');
  pick(container, 'Engineering');
  fireEvent.change(container.querySelector('input[type="file"][multiple]'), { target: { files: [pdf('paper.pdf')] } });
  const [start, end] = container.querySelectorAll('input[type="date"]');
  fireEvent.change(start, { target: { value: '2026-01-05' } });
  fireEvent.change(end, { target: { value: '2026-11-30' } });
  radio(container, 'ongoingStudy');
  radio(container, 'publishedStudy');
  radio(container, 'typeOfResearch');
  radio(container, 'socioeconomicObjective');
  radio(container, 'urdeaAgenda');
  radio(container, 'cluster');
  radio(container, 'presenterQualification-0');
  radio(container, 'presenterSpecialization-0');
  radio(container, 'presenterTimeSpent-0');
  radio(container, 'presenterSourceOfFunding-0');
  const answer = label => screen.getByText(label, { selector: 'h4' }).parentElement.querySelector('input');
  fireEvent.change(answer(/Presenter #1: Age/), { target: { value: '41' } });
  fireEvent.change(answer(/Presenter #1: Sex/), { target: { value: 'Female' } });

  expect(await allFilled()).toBeInTheDocument();
});
