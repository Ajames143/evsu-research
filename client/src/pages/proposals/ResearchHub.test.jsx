import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { vi } from 'vitest';
import NewSubmissionButton from '../../components/proposals/NewSubmissionButton.jsx';
import { ConfirmProvider } from '../../components/ui/ConfirmDialog.jsx';
import ResearchHub from './ResearchHub.jsx';
import ProposalEdit from './ProposalEdit.jsx';

const quickCreate = vi.hoisted(() => vi.fn());
const updateDraftForm = vi.hoisted(() => vi.fn());
const useFetch = vi.hoisted(() => vi.fn(() => ({})));

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { role: 'faculty', first_name: 'Alex' } }),
}));
vi.mock('../../api/proposalsApi.js', () => ({ proposalsApi: { quickCreate, updateDraftForm } }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch }));
vi.mock('../../hooks/useDuplicateCheck.js', () => ({
  useDuplicateCheck: () => ({ duplicates: [], checking: false }),
}));
vi.mock('../../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn() }) }));
vi.mock('./ResearchList.jsx', () => ({ default: () => null }));
vi.mock('./OngoingResearch.jsx', () => ({ default: () => null }));
vi.mock('../../components/ui/AuthorPanel.jsx', () => ({ default: () => null }));
vi.mock('./ProposalCreate.jsx', () => ({
  default: ({ draftType, draftData }) => <>
    <h1>{draftType} draft form</h1>
    {draftData && <p>{draftData.proposal.title}</p>}
  </>,
}));

function renderResearch(path = '/') {
  const router = createMemoryRouter([
    { path: '/', element: <NewSubmissionButton /> },
    { path: '/research/hub', element: <ResearchHub /> },
    { path: '/research/:id', element: <h1>Saved research</h1> },
    { path: '/research/:id/edit', element: <ProposalEdit /> },
  ], { initialEntries: [path] });
  render(<ConfirmProvider><RouterProvider router={router} /></ConfirmProvider>);
}

const reviewForms = [
  ['Proposal (Research Hearing)', 'proposal', 'R&D Proposal'],
  ['Complete Paper (In-House Review)', 'complete_paper', 'In-House Review'],
];

it.each(reviewForms)('opens the full %s form from Add Research', async (label, type) => {
  renderResearch();
  fireEvent.click(screen.getByRole('link', { name: /add research/i }));
  fireEvent.click(await screen.findByRole('link', { name: label }));

  expect(await screen.findByRole('heading', { name: `${type} draft form` })).toBeInTheDocument();
});

it.each(reviewForms)('opens the original %s form after choosing to fill missing fields', async (_, type, formName) => {
  useFetch.mockImplementation(url => url === '/proposals/42' ? {
    data: {
      proposal: { id: 42, status: 'draft', submission_type: type, title: 'Coastal monitoring study' },
    },
  } : {});
  renderResearch('/research/42/edit');
  expect(screen.getByRole('link', { name: 'Edit Summary Form' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: `Fill missing fields in ${formName}` }));
  expect(await screen.findByRole('heading', { name: `${type} draft form` })).toBeInTheDocument();
  expect(screen.getByText('Coastal monitoring study')).toBeInTheDocument();
  expect(useFetch).toHaveBeenCalledWith('/proposals/42', { readiness: 1 });
});

it('edits the saved Summary Form and clears an optional field on the same draft', async () => {
  useFetch.mockImplementation(url => url === '/proposals/42' ? {
    data: {
      proposal: {
        id: 42, status: 'draft', submission_type: 'proposal', title: 'Coastal monitoring study',
        quarter: 3, venue: 'EVSU Main Campus', start_date: '2026-08-01T00:00:00.000Z',
      },
      authors: [
        { id: 1, author_role: 'lead', name: 'Alex Santos' },
        { id: 2, author_role: 'co', name: 'Sam Reyes' },
      ],
      documents: [{ id: 1, doc_type: 'proposal', file_name: 'study.pdf' }],
    },
  } : {});
  updateDraftForm.mockResolvedValue({ data: { id: 42 } });
  renderResearch('/research/42/edit');
  fireEvent.click(screen.getByRole('link', { name: 'Edit Summary Form' }));

  expect(screen.getByRole('heading', { name: 'Summary Form' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Submission type' })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'Quarter' })).toHaveValue('3');
  expect(screen.getByLabelText('Start Date')).toHaveValue('2026-08-01');
  expect(screen.getByText('Sam Reyes')).toBeInTheDocument();
  expect(screen.getByText('study.pdf')).toBeInTheDocument();
  const venue = screen.getByRole('textbox', { name: 'Venue' });
  expect(venue).toHaveValue('EVSU Main Campus');
  fireEvent.change(venue, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

  expect(await screen.findByRole('heading', { name: 'Saved research' })).toBeInTheDocument();
  const [id, payload] = updateDraftForm.mock.calls[0];
  expect(id).toBe(42);
  expect(payload.get('form_mode')).toBe('summary');
  expect(payload.get('title')).toBe('Coastal monitoring study');
  expect(payload.get('venue')).toBe('');
  expect(payload.getAll('documents')).toEqual([]);
});

it.each(reviewForms)('saves Summary Form as a %s draft', async (_, type) => {
  quickCreate.mockReset().mockResolvedValue({ data: { id: 42 } });
  renderResearch('/research/hub?view=add');
  fireEvent.click(screen.getByRole('link', { name: 'Summary Form' }));
  fireEvent.change(await screen.findByRole('textbox', { name: /title/i }), {
    target: { value: 'Coastal monitoring study' },
  });

  const save = screen.getByRole('button', { name: 'Save as Draft' });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByRole('combobox', { name: 'Submission type' }), { target: { value: type } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Quarter' }), { target: { value: '3' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Venue' }), {
    target: { value: '  EVSU Main Campus  ' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'Host' }), {
    target: { value: '  RMEO  ' },
  });
  fireEvent.click(save);

  expect(await screen.findByRole('heading', { name: 'Saved research' })).toBeInTheDocument();
  expect(quickCreate).toHaveBeenCalledTimes(1);
  const [draft] = quickCreate.mock.calls[0];
  expect(draft.get('title')).toBe('Coastal monitoring study');
  expect(draft.get('submission_type')).toBe(type);
  expect(draft.get('quarter')).toBe('3');
  expect(draft.get('venue')).toBe('EVSU Main Campus');
  expect(draft.get('host')).toBe('RMEO');
});
