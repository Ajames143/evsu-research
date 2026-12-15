import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import ProposalDetail from './ProposalDetail.jsx';

const mockUser = vi.hoisted(() => ({ role: 'staff' }));
vi.mock('../../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: mockUser }) }));
vi.mock('../../components/ui/AuthorPanel.jsx', () => ({ default: () => <div>Author list</div> }));
vi.mock('../../components/proposals/PolicyUtilizationPanel.jsx', () => ({ default: () => <div>Policy records</div> }));
const mockStartPaper = vi.hoisted(() => vi.fn());
const mockRemove = vi.hoisted(() => vi.fn());
const mockSubmit = vi.hoisted(() => vi.fn());
vi.mock('../../api/proposalsApi', async (importOriginal) => {
  const actual = await importOriginal();
  const proposalsApi = { ...actual.proposalsApi, startPaper: mockStartPaper, remove: mockRemove, submit: mockSubmit };
  return { ...actual, proposalsApi, default: proposalsApi };
});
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
        { key: 'hearing', label: 'Proposal Hearing', state: 'na', text: 'No proposal on file' },
        { key: 'implementation', label: 'Implementation', state: 'not_started', text: 'No implementation status recorded' },
        { key: 'in_house_review', label: 'In-House Review', state: 'not_started', text: 'Complete Paper draft — not submitted' },
        { key: 'publication', label: 'Publication', state: 'attention', text: 'Returned for correction' },
      ],
    },
    '/proposals/12/links': { submission_type: 'complete_paper', publications: [] },
    '/proposals/12/opportunities': { dimensions: [], ratings: [] },
  };
  resources['/proposals/13'] = {
    ...resources['/proposals/12'],
    proposal: { ...resources['/proposals/12'].proposal, id: 13, parent_proposal_id: 7 },
  };
  resources['/proposals/13/lifecycle'] = {
    ...resources['/proposals/12/lifecycle'],
    project: { proposal: { id: 7, stage: 'revision' }, papers: [{ id: 13 }] },
    tracks: [
      { key: 'hearing', label: 'Proposal Hearing', state: 'attention', text: 'Revision' },
      ...resources['/proposals/12/lifecycle'].tracks.slice(1),
    ],
  };
  resources['/proposals/14'] = {
    ...resources['/proposals/12'],
    proposal: { ...resources['/proposals/12'].proposal, id: 14, submission_type: 'proposal' },
  };
  resources['/proposals/14/lifecycle'] = {
    ...resources['/proposals/12/lifecycle'],
    project: { proposal: { id: 14 }, papers: [] },
    tracks: [
      { key: 'hearing', label: 'Proposal Hearing', state: 'not_started', text: 'Draft — not submitted' },
      ...resources['/proposals/12/lifecycle'].tracks.slice(1),
    ],
  };
  // Saved complete papers already presented (17) or accepted (18).
  resources['/proposals/17'] = { ...resources['/proposals/12'],
    proposal: { ...resources['/proposals/12'].proposal, id: 17, display_stage: 'presented' } };
  resources['/proposals/18'] = { ...resources['/proposals/12'],
    proposal: { ...resources['/proposals/12'].proposal, id: 18, stage: 'completed', status: 'completed' } };
  resources['/proposals/17/lifecycle'] = resources['/proposals/12/lifecycle'];
  resources['/proposals/18/lifecycle'] = resources['/proposals/12/lifecycle'];
  // A proposal in hearing, seen by a coordinator whose scope does or doesn't cover it.
  for (const [id, inScope] of [[15, false], [16, true]]) {
    resources['/proposals/' + id] = {
      proposal: { id, instructor_id: 60, status: 'under_review', stage: 'research_hearing',
        title: 'Pedal generator', submission_type: 'proposal' },
      viewer: { in_scope: inScope },
    };
    resources['/proposals/' + id + '/lifecycle'] = resources['/proposals/14/lifecycle'];
  }
  // An approved project (19) and one still in hearing (20), owned by instructor 7.
  for (const [id, stage] of [[19, 'ongoing'], [20, 'research_hearing']]) {
    resources['/proposals/' + id] = {
      proposal: { id, instructor_id: 7, status: stage, stage, title: 'Solar dryer', submission_type: 'proposal' },
    };
    resources['/proposals/' + id + '/lifecycle'] = resources['/proposals/14/lifecycle'];
  }
  // An accepted paper started from proposal 7.
  resources['/proposals/21'] = { ...resources['/proposals/12'],
    proposal: { ...resources['/proposals/12'].proposal, id: 21, stage: 'completed', status: 'completed', parent_proposal_id: 7 } };
  resources['/proposals/21/lifecycle'] = resources['/proposals/13/lifecycle'];
  // Ongoing proposals whose complete paper is saved (22) or submitted (23).
  for (const [id, paperStage] of [[22, 'draft'], [23, 'submitted']]) {
    resources['/proposals/' + id] = {
      proposal: { id, instructor_id: 7, status: 'ongoing', stage: 'ongoing', title: 'Pedal generator', submission_type: 'proposal' },
      linked_paper: { id: 90 + id, title: 'Pedal generator', stage: paperStage },
    };
    resources['/proposals/' + id + '/lifecycle'] = resources['/proposals/14/lifecycle'];
  }
  return { useFetch: url => ({ data: resources[url], loading: false }) };
});

afterEach(() => { cleanup(); mockUser.role = 'staff'; delete mockUser.instructor_id; });

function openDetail(path = '/research/12') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/research/:id" element={<ProposalDetail />} /></Routes>
    </MemoryRouter>,
  );
}

it('follows the In-House Review of its complete paper once that paper is submitted', () => {
  openDetail('/research/22');
  expect(screen.queryByText('For In-House Review')).not.toBeInTheDocument();
  cleanup();

  openDetail('/research/23');
  for (const step of ['Saved', 'Submitted', 'For In-House Review', 'Completed']) {
    expect(screen.getAllByText(step).length).toBeGreaterThan(0);
  }
  expect(screen.getByRole('link', { name: 'complete paper' })).toHaveAttribute('href', '/research/113');
});

it('lists the same steps in the Research Lifecycle as the stage stepper shows', () => {
  // Proposal 20 is at its hearing, while its lifecycle data still reads draft.
  openDetail('/research/20');
  const step = label => screen.getAllByText(label).map(el => el.parentElement)
    .find(el => el.textContent.includes('Current step') || el.textContent.includes('Completed') || el.textContent.includes('Not yet'));
  expect(step('Proposal Hearing')).toHaveTextContent('Current step');
  expect(step('Submitted')).toHaveTextContent('Completed');
  expect(step('Draft - not Submitted')).toHaveTextContent('Completed');
  cleanup();

  // Once its paper is submitted, both follow the In-House Review.
  openDetail('/research/23');
  expect(step('For In-House Review')).toHaveTextContent('Not yet');
  expect(screen.queryByText('Proposal Hearing')).not.toBeInTheDocument();
});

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
  expect(overview.getByRole('region', { name: 'Short Form' })).toBeInTheDocument();
  expect(screen.queryByText('Details', { exact: true })).not.toBeInTheDocument();

  const summaryTab = tabs.getByRole('tab', { name: 'Short Form' });
  expect(tabs.getAllByRole('tab')[1]).toBe(summaryTab);
  expect(summaryTab.querySelector('.fa-clipboard-list')).toBeInTheDocument();
  fireEvent.click(summaryTab);
  const summary = screen.getByRole('tabpanel', { name: 'Short Form' });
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

it('lists a complete paper\'s own stepper steps as its lifecycle, like a proposal', () => {
  openDetail('/research/12?tab=lifecycle');
  const panel = within(screen.getByRole('tabpanel', { name: 'Research Lifecycle' }));
  const step = label => panel.getByText(label).parentElement;
  expect(step('Saved')).toHaveTextContent('Current step');
  for (const label of ['Submitted', 'For In-House Review', 'Completed']) expect(step(label)).toHaveTextContent('Not yet');
  expect(panel.queryByRole('region', { name: 'Proposal progress' })).toBeNull();
  expect(panel.queryByText('This proposal and its complete paper, on every track')).toBeNull();
  for (const label of ['Implementation', 'Proposal Hearing', 'Publication']) expect(panel.queryByText(label)).toBeNull();
});

it('shows a proposal\'s five steps as lifecycle items, with the current one marked', () => {
  openDetail('/research/14?tab=lifecycle');
  const panel = within(screen.getByRole('tabpanel', { name: 'Research Lifecycle' }));
  expect(panel.queryByRole('region', { name: 'Proposal progress' })).toBeNull();
  const steps = ['Draft - not Submitted', 'Submitted', 'Ongoing', 'Proposal Hearing', 'Revision', 'Accepted', 'Ongoing Study'];
  for (const step of steps) expect(panel.getByText(step)).toBeInTheDocument();
  expect(panel.getByText('Draft - not Submitted').parentElement).toHaveTextContent('Current step');
  expect(panel.getAllByText('Not yet')).toHaveLength(6);
  for (const label of ['Implementation', 'In-House Review', 'Publication']) {
    expect(panel.queryAllByText(label)).toHaveLength(0);
  }
});

it('shows a paper started from a proposal on its own steps, not the proposal\'s', () => {
  openDetail('/research/13?tab=lifecycle');
  const panel = within(screen.getByRole('tabpanel', { name: 'Research Lifecycle' }));
  expect(panel.getByText('Saved').parentElement).toHaveTextContent('Current step');
  expect(panel.queryByRole('region', { name: 'Proposal progress' })).toBeNull();
  expect(panel.queryByText('Revision')).toBeNull();
});

it('hides outcome and update actions from a coordinator outside the record\'s scope', () => {
  mockUser.role = 'coordinator';
  openDetail('/research/15');
  expect(screen.queryByRole('button', { name: /mark hearing completed/i })).toBeNull();
  expect(screen.queryByRole('button', { name: /^approve$/i })).toBeNull();
  expect(screen.queryByRole('button', { name: /request update/i })).toBeNull();
  cleanup();

  openDetail('/research/16');
  expect(screen.getByRole('button', { name: /mark hearing completed/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /^approve$/i })).toBeInTheDocument();
});

it('lets only admin accept a saved complete paper directly', () => {
  mockUser.role = 'admin';
  openDetail('/research/12');
  expect(screen.getByRole('button', { name: /accept as completed research/i })).toBeInTheDocument();
  cleanup();

  mockUser.role = 'coordinator';
  openDetail('/research/12');
  expect(screen.queryByRole('button', { name: /accept as completed research/i })).toBeNull();
});

it('shows submission readiness only on a newly saved paper, not on one presented, published or accepted', () => {
  openDetail('/research/12');
  expect(screen.getByText('Submission readiness')).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Progress' })).toBeInTheDocument();
  cleanup();

  for (const id of [17, 18]) {
    openDetail('/research/' + id);
    expect(screen.queryByText('Submission readiness')).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Progress' })).toBeNull();
    cleanup();
  }
});

it('lets the owner start the complete paper of an approved project', async () => {
  mockUser.role = 'faculty';
  mockUser.instructor_id = 7;
  mockStartPaper.mockResolvedValue({ data: { id: 12, existing: false } });
  openDetail('/research/19');
  fireEvent.click(screen.getByRole('button', { name: /Start Complete Paper/ }));
  await waitFor(() => expect(mockStartPaper).toHaveBeenCalledWith('19'));
  expect(await screen.findByText('Complete paper started as a saved draft.')).toBeInTheDocument();
  expect(screen.getAllByText('Coastal study').length).toBeGreaterThan(0);
});

it('offers Start Complete Paper only to the owner of an approved project', () => {
  mockUser.role = 'faculty';
  mockUser.instructor_id = 7;
  openDetail('/research/20');
  expect(screen.queryByRole('button', { name: /Start Complete Paper/ })).not.toBeInTheDocument();
  cleanup();
  mockUser.instructor_id = 8;
  openDetail('/research/19');
  expect(screen.queryByRole('button', { name: /Start Complete Paper/ })).not.toBeInTheDocument();
});
it('warns an admin that deleting an accepted paper deletes its proposal too', async () => {
  mockUser.role = 'admin';
  mockRemove.mockResolvedValue({ data: {} });
  openDetail('/research/18');
  fireEvent.click(screen.getByRole('button', { name: 'Delete research' }));
  expect(screen.queryByText(/proposal this paper completes is deleted too/)).not.toBeInTheDocument();
  cleanup();
  openDetail('/research/21');
  fireEvent.click(screen.getByRole('button', { name: 'Delete research' }));
  expect(screen.getByText('Delete this complete paper?')).toBeInTheDocument();
  expect(screen.getByText(/proposal this paper completes is deleted too/)).toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Delete$/ }));
  await waitFor(() => expect(mockRemove).toHaveBeenCalledWith('21'));
});

it('warns that deleting a proposal deletes its complete papers too', () => {
  mockUser.role = 'admin';
  openDetail('/research/14');
  fireEvent.click(screen.getByRole('button', { name: 'Delete research' }));
  expect(screen.getByText('Delete this proposal?')).toBeInTheDocument();
  expect(screen.getByText(/complete paper started from this proposal is deleted too/)).toBeInTheDocument();
});

it('goes Back to the list the record was opened from', () => {
  sessionStorage.setItem('rmeims_previous_page', '/reviews?view=submissions&filter=saved');
  openDetail('/research/12');
  expect(screen.getByRole('link', { name: 'Hearing & In-House' })).toHaveAttribute('href', '/reviews?view=submissions&filter=saved');
  cleanup();
  sessionStorage.clear();
  openDetail('/research/12');
  expect(screen.getByRole('link', { name: 'Research' })).toHaveAttribute('href', '/research');
});

it('names each missing field when the draft is not ready to submit', async () => {
  mockUser.role = 'faculty';
  mockUser.instructor_id = 7;
  mockSubmit.mockRejectedValueOnce({ response: { data: {
    error: 'Proposal is not ready to submit.', missing: ['presenter_name', 'endorsement'],
  } } });
  openDetail('/research/12');
  fireEvent.click(screen.getByRole('button', { name: /Submit for Review/ }));
  expect(await screen.findByText('Proposal is not ready to submit.')).toBeInTheDocument();
  expect(screen.getByText(/Fill in the missing fields/)).toBeInTheDocument();
  expect(screen.getByText("Enter the presenter's name.")).toBeInTheDocument();
  expect(screen.getByText(/Attach the endorsement PDF/)).toBeInTheDocument();
});

it('moves the stepper and lifecycle to Ongoing Study once the project is marked ongoing', () => {
  openDetail('/research/19');
  const step = label => screen.getAllByText(label).map(el => el.parentElement)
    .find(el => /Current step|Completed|Not yet/.test(el.textContent));
  expect(step('Ongoing Study')).toHaveTextContent('Current step');
  expect(step('Accepted')).toHaveTextContent('Completed');
  expect(document.querySelector('[aria-current="step"]')).toHaveTextContent('Ongoing Study');
});

it('names the paper\'s current step in the header badge once its complete paper is submitted', () => {
  openDetail('/research/22');
  expect(document.querySelector('.research-detail__title-block')).toHaveTextContent('Ongoing');
  cleanup();
  openDetail('/research/23');
  const badges = document.querySelector('.research-detail__title-block > div');
  expect(badges).toHaveTextContent('Submitted');
  expect(badges).not.toHaveTextContent('Ongoing');
});
