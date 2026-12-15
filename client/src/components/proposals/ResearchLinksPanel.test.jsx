import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import ResearchLinksPanel from './ResearchLinksPanel.jsx';

const fetchState = vi.hoisted(() => ({ data: null }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({ data: fetchState.data, loading: false, error: null, refetch: vi.fn() }) }));
vi.mock('../../api/proposalsApi', () => ({ proposalsApi: {} }));

const paperLinks = extra => ({
  submission_type: 'complete_paper',
  parent: { id: 42, title: 'Pedal Generator', stage: 'ongoing' },
  papers: [], publications: [], can_link: true, options: { parents: [], publications: [] },
  ...extra,
});

beforeEach(() => { fetchState.data = null; });

it('shows the proposal as Completed and offers no Unlink once the paper is accepted', () => {
  fetchState.data = paperLinks({ paper_accepted: true });
  render(<MemoryRouter><ResearchLinksPanel proposalId={111} /></MemoryRouter>);
  expect(screen.getByText('Completed by this accepted paper')).toBeInTheDocument();
  expect(screen.getByText(/^Completed$/)).toBeInTheDocument();
  expect(screen.queryByText('Ongoing')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Unlink' })).not.toBeInTheDocument();
});

it('keeps the proposal stage and Unlink while the paper is still in review', () => {
  fetchState.data = paperLinks({ paper_accepted: false });
  render(<MemoryRouter><ResearchLinksPanel proposalId={111} /></MemoryRouter>);
  expect(screen.getByText('Ongoing')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Unlink' })).toBeInTheDocument();
});
