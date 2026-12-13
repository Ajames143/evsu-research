import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import ProposalDetail from './ProposalDetail.jsx';

vi.mock('../../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: { role: 'staff' } }) }));
vi.mock('../../components/ui/AuthorPanel.jsx', () => ({ default: () => <div>Author list</div> }));
vi.mock('../../components/proposals/PolicyUtilizationPanel.jsx', () => ({ default: () => <div>Policy records</div> }));
vi.mock('../../hooks/useFetch.js', () => {
  const resources = {
    '/proposals/12': {
      proposal: {
        id: 12, instructor_id: 7, status: 'draft', stage: 'draft', title: 'Coastal study',
        submission_type: 'complete_paper', type_of_research: 'Applied Research', venue: 'Main Campus',
      },
      presenter_entries: [{ id: 1, name: 'Example Presenter', time_spent_percent: 20 }],
      submission_readiness: { completed: 10, total: 15 },
    },
    '/proposals/12/lifecycle': {
      opportunities: [], project: { papers: [] }, follow_ups: [],
      tracks: [
        { key: 'hearing', label: 'Research Hearing', state: 'na', text: 'No proposal on file' },
        { key: 'implementation', label: 'Implementation', state: 'not_started', text: 'No implementation status recorded' },
        { key: 'in_house_review', label: 'In-House Review', state: 'not_started', text: 'Complete Paper draft — not submitted' },
        { key: 'publication', label: 'Publication', state: 'attention', text: 'Returned for correction' },
      ],
    },
    '/proposals/12/links': { submission_type: 'complete_paper', publications: [] },
    '/proposals/12/opportunities': { dimensions: [], ratings: [] },
  };
  return { useFetch: url => ({ data: resources[url], loading: false }) };
});

afterEach(cleanup);

function openDetail(path = '/research/12') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/research/:id" element={<ProposalDetail />} /></Routes>
    </MemoryRouter>,
  );
}

it('uses Overview for all sections and opens each section from the same row', () => {
  openDetail();
  const tabs = within(screen.getByRole('tablist', { name: 'Research information' }));
  const sections = [
    ['Research Lifecycle', 'Last confirmed by researcher: Not yet'],
    ['Authors', 'Author list'],
    ['Study', 'Main Campus'],
    ['Classification', 'Applied Research'],
    ['DOST Survey', 'Presenter #1: Example Presenter'],
    ['Linked Research', 'Proposal this paper completes'],
    ['Policy Utilization', 'Policy records'],
    ['Research Opportunities', 'Rated by ORME.'],
  ];
  expect(tabs.getByRole('tab', { name: 'Overview', selected: true })).toBeInTheDocument();
  const overview = within(screen.getByRole('tabpanel', { name: 'Overview' }));
  for (const [, text] of sections) expect(overview.getAllByText(text).length).toBeGreaterThan(0);
  expect(overview.getByRole('region', { name: 'Summary Form' })).toBeInTheDocument();
  expect(screen.queryByText('Details', { exact: true })).not.toBeInTheDocument();

  const summaryTab = tabs.getByRole('tab', { name: 'Summary Form' });
  expect(tabs.getAllByRole('tab')[1]).toBe(summaryTab);
  expect(summaryTab.querySelector('.fa-clipboard-list')).toBeInTheDocument();
  fireEvent.click(summaryTab);
  const summary = screen.getByRole('tabpanel', { name: 'Summary Form' });
  expect(summary).toHaveTextContent('Coastal study');
  expect(summary.querySelector('.fa-clipboard-list')).toBeNull();

  for (const [label, text] of sections) {
    const tab = tabs.getByRole('tab', { name: label });
    const icon = tab.querySelector('i');
    expect(icon).toBeInTheDocument();
    fireEvent.click(tab);
    const panelElement = screen.getByRole('tabpanel', { name: label });
    const panel = within(panelElement);
    expect(panelElement.querySelector(`.${icon.classList[1]}`)).toBeNull();
    expect(panel.getByText(text)).toBeInTheDocument();
    expect(panel.queryByText('Coastal study')).not.toBeInTheDocument();
  }

  for (const label of ['Documents', 'Reviews']) {
    fireEvent.click(tabs.getByRole('tab', { name: label }));
    expect(screen.getByRole('tabpanel', { name: label })).toBeInTheDocument();
  }
  fireEvent.click(tabs.getByRole('tab', { name: 'Progress' }));
  expect(screen.getByRole('tabpanel', { name: 'Progress' })).toHaveTextContent('66%');
  fireEvent.click(tabs.getByRole('tab', { name: 'Overview' }));
  expect(screen.getByRole('tabpanel', { name: 'Overview' })).toHaveTextContent('Policy records');
});

it('keeps existing policy links usable and supports keyboard navigation', () => {
  openDetail('/research/12#policy-utilization');
  const policy = screen.getByRole('tab', { name: 'Policy Utilization', selected: true });
  expect(screen.getByRole('tabpanel', { name: 'Policy Utilization' })).toHaveTextContent('Policy records');

  fireEvent.keyDown(policy, { key: 'Home' });
  expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toHaveFocus();
});

it('shows the draft submission status separately from implementation', () => {
  openDetail('/research/12?tab=lifecycle');
  const panel = within(screen.getByRole('tabpanel', { name: 'Research Lifecycle' }));
  expect(panel.getByText('No implementation status recorded')).toBeInTheDocument();
  expect(panel.getByText('Complete Paper draft — not submitted')).toBeInTheDocument();
  expect(panel.getByText('Returned for correction')).toBeInTheDocument();
});
