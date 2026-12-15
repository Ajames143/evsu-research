import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import OngoingResearch from './OngoingResearch.jsx';
import ResearchOutputBackLink from '../../components/proposals/ResearchOutputBackLink.jsx';

const mockUser = vi.hoisted(() => ({
  id: 30, instructor_id: 38, role: 'faculty', first_name: 'Greg', last_name: 'Campos',
}));
const mockRequestUpdate = vi.hoisted(() => vi.fn());
const mockListPublications = vi.hoisted(() => vi.fn());
const mockListOutputs = vi.hoisted(() => vi.fn());

// Mock useAuth
vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: mockUser }),
}));

vi.mock('../../api/proposalsApi.js', () => ({
  proposalsApi: { requestUpdate: mockRequestUpdate, outputRecords: mockListOutputs },
}));
vi.mock('../../api/publicationsApi.js', () => ({
  publicationsApi: { list: mockListPublications },
}));

// Mock useFetch
const mockProposals = [
  {
    id: 39,
    title: 'AI-Powered Microclimate Monitoring and Crop Yield Prediction for Leyte Highland Farms',
    // An accepted complete paper: only In-House Review completes research.
    submission_type: 'complete_paper',
    stage: 'completed',
    status: 'completed',
    progress_percent: 100,
    cycle_year: 2026,
    quarter: 4,
    instructor_id: 38,
    first_name: 'Greg',
    last_name: 'Campos',
    academic_rank: 'Associate Professor I',
    co_authors: 'Aljon Abines',
    is_ongoing: 0,
    has_tech_transfer: 0,
    has_policy: 0,
    has_commercialization: 1,
    has_publication: 1,
    tech_transfer_potential: 1,
    future_plan_pathways: JSON.stringify(['publication', 'policy_utilization']),
    future_plans: 'Prepare a policy recommendation for agricultural support.',
  },
  {
    id: 40,
    title: 'Active IoT Irrigation Management System',
    submission_type: 'proposal',
    stage: 'ongoing',
    status: 'active',
    progress_percent: 50,
    cycle_year: 2026,
    quarter: 2,
    instructor_id: 38,
    first_name: 'Greg',
    last_name: 'Campos',
    academic_rank: 'Instructor II',
    is_ongoing: 1,
    has_tech_transfer: 0,
    has_policy: 0,
    has_commercialization: 0,
    has_publication: 0,
    future_plan_pathways: JSON.stringify(['further_research']),
  },
  {
    id: 41,
    title: 'Solar-Powered Cold Storage for Smallholder Vegetable Farmers in Eastern Visayas',
    submission_type: 'proposal',
    stage: 'submitted',
    status: 'submitted',
    progress_percent: 10,
    cycle_year: 2026,
    quarter: 4,
    instructor_id: 99,
    first_name: 'Aljon',
    last_name: 'Abines',
    academic_rank: 'Professor I',
    co_authors: null,
    co_author_instructor_ids: null,
    is_ongoing: 0,
    has_tech_transfer: 0,
    has_policy: 0,
    has_commercialization: 0,
    has_publication: 0
  },
  {
    id: 42,
    title: 'Smart Aquaponics Monitoring System',
    submission_type: 'proposal',
    stage: 'ongoing',
    status: 'active',
    progress_percent: 40,
    cycle_year: 2026,
    quarter: 3,
    instructor_id: 99,
    first_name: 'Aljon',
    last_name: 'Abines',
    academic_rank: 'Professor I',
    co_authors: 'Greg Campos',
    co_author_instructor_ids: '38',
    is_ongoing: 1,
    has_tech_transfer: 0,
    has_policy: 0,
    has_commercialization: 0,
    has_publication: 0
  }
];

let researchRows = mockProposals;

vi.mock('../../hooks/useFetch.js', () => ({
  useFetch: () => ({
    data: { data: researchRows },
    loading: false,
    error: null,
    refetch: vi.fn()
  })
}));

describe('OngoingResearch UI and Badging', () => {
  beforeEach(() => {
    researchRows = mockProposals;
    Object.assign(mockUser, {
      id: 30, instructor_id: 38, role: 'faculty', first_name: 'Greg', last_name: 'Campos',
    });
    mockRequestUpdate.mockReset();
    mockRequestUpdate.mockResolvedValue({ data: { message: 'Update request sent.' } });
    mockListPublications.mockReset().mockResolvedValue({ data: { data: [], meta: { total: 0, last_page: 0 } } });
    mockListOutputs.mockReset().mockResolvedValue({ data: { data: [], counts: { presentation: 0 }, meta: { total: 0, last_page: 0 } } });
  });

  it('counts only complete papers under All Pathways, never a proposal', () => {
    researchRows = [{ id: 85, title: 'Hearing proposal', submission_type: 'proposal', stage: 'research_hearing',
      status: 'under_review', progress_percent: 0, instructor_id: 38, cycle_year: 2026, quarter: 1 }];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    // All Research: the proposal is listed, but it has no pathways.
    expect(screen.getByText('Hearing proposal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /All Pathways/ })).toHaveTextContent('0');
    // Proposals tab: no Pathway filter at all.
    fireEvent.click(screen.getByRole('button', { name: /^Proposals/i }));
    expect(screen.getByText('Hearing proposal')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /All Pathways/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Complete Papers/i }));

    expect(screen.queryByText('Hearing proposal')).not.toBeInTheDocument();
    expect(screen.getByTitle('Filter by Status: All Statuses')).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: /All Pathways/ })).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: /All Years/ })).toHaveTextContent('0');
  });

  it('shows each draft\'s progress toward submission', () => {
    const draft = { submission_type: 'proposal', stage: 'draft', status: 'draft', progress_percent: 0, instructor_id: 38 };
    researchRows = [
      { ...draft, id: 201, title: 'Half-done draft', submission_readiness: { completed: 5, total: 9 } },
      { ...draft, id: 202, title: 'Finished draft', submission_readiness: { completed: 9, total: 9 } },
      { ...mockProposals[1] },
      // A saved paper already presented elsewhere: ORME accepts it, no submission.
      { ...draft, id: 203, title: 'Presented saved paper', submission_type: 'complete_paper', research_status: 'draft',
        has_presentation: 1, submission_readiness: { completed: 3, total: 9 } },
    ];

    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    const bars = screen.getAllByRole('progressbar', { name: 'Draft progress' });
    expect(bars).toHaveLength(2);
    expect(within(screen.getByText('Half-done draft').closest('tr')).getByText('55% complete · 5/9')).toBeInTheDocument();
    expect(within(screen.getByText('Half-done draft').closest('tr')).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '55');
    expect(within(screen.getByText('Finished draft').closest('tr')).getByText('Ready to submit')).toBeInTheDocument();
    expect(within(screen.getByText(mockProposals[1].title).closest('tr')).queryByRole('progressbar')).not.toBeInTheDocument();
    // A saved paper is not listed until its In-House Review is Completed.
    expect(screen.queryByText('Presented saved paper')).not.toBeInTheDocument();
  });

  it('uses the Research pagination footer for the Publication output table', async () => {
    const publications = Array.from({ length: 101 }, (_, index) => ({
      id: index + 1,
      title: `Research output ${index + 1}`,
      publication_status: 'published',
    }));
    mockListPublications.mockImplementation(async ({ page, per_page }) => ({
      data: {
        data: publications.slice((page - 1) * per_page, page * per_page),
        meta: { total: publications.length, last_page: Math.ceil(publications.length / per_page) },
      },
    }));
    render(<MemoryRouter initialEntries={['/research?track=publication']}><OngoingResearch /></MemoryRouter>);

    expect(await screen.findByText('Page 1 of 5')).toBeInTheDocument();
    expect(screen.getByLabelText('Rows per page')).toHaveValue('25');
    expect(screen.queryByText('Research output 26')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '100' } });
    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Next page'));
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByText('Research output 101')).toBeInTheDocument();
    expect(mockListPublications).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, per_page: 100 }));
  });

  it('counts and shows publication records even when they have no linked research', async () => {
    const publications = Array.from({ length: 10 }, (_, index) => ({
      id: index + 100,
      title: `Faculty publication ${index + 1}`,
      first_name: index === 0 ? 'Aljon' : 'Greg',
      last_name: index === 0 ? 'Abines' : 'Campos',
      co_author_names: index === 0 ? 'Greg Campos' : null,
      proposal_id: null,
      publication_status: 'published',
    }));
    mockListPublications.mockImplementation(({ per_page }) => Promise.resolve({
      data: { data: publications.slice(0, per_page), meta: { total: 10, last_page: Math.ceil(10 / per_page) } },
    }));

    render(
      <MemoryRouter initialEntries={['/research?type=complete_paper']}>
        <Routes>
          <Route path="/research" element={<OngoingResearch />} />
          <Route path="/publications" element={<ResearchOutputBackLink />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTitle('Filter by Pathway: All Pathways'));
    fireEvent.click(await screen.findByRole('option', { name: /Publication\s*10/ }));

    expect(await screen.findByText('Faculty publication 10')).toBeInTheDocument();
    expect(screen.getByText('10 publications')).toBeInTheDocument();
    const detail = new URL(screen.getByRole('link', { name: 'Faculty publication 1' }).href);
    expect(detail.searchParams.get('view')).toBe('100');
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument();
    expect(screen.queryByText(mockProposals[0].title)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Open publications' }));
    const back = await screen.findByRole('link', { name: 'Back to Research Output' });
    expect(back).toHaveAttribute('href', '/research?type=complete_paper&track=publication');
    fireEvent.click(back);
    expect(await screen.findByText('Faculty publication 10')).toBeInTheDocument();
  });

  it('uses tracked presentation records instead of proposal links', async () => {
    const presentation = { id: 12, record_type: 'presentation', title: 'Faculty conference record', author: 'Greg Campos', status: 'accepted' };
    mockListOutputs.mockImplementation(({ track }) => Promise.resolve({ data: {
      data: track === 'presentation' ? [presentation] : [],
      counts: { presentation: 1 }, meta: { total: track === 'presentation' ? 1 : 0, last_page: 1 },
    } }));

    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    fireEvent.click(screen.getByTitle('Filter by Pathway: All Pathways'));
    fireEvent.click(await screen.findByRole('option', { name: /Presentation\s*1/ }));
    expect(await screen.findByText('Faculty conference record')).toBeInTheDocument();
    expect(screen.getByText('Accepted')).toBeInTheDocument();
    expect(new URL(screen.getByRole('link', { name: 'Open presentations' }).href).pathname).toBe('/presentations');
    expect(screen.queryByText(mockProposals[0].title)).not.toBeInTheDocument();
  });

  it('correctly badges completed research as Complete Paper without an Ongoing badge', () => {
    const { container } = render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    // AI-Powered Microclimate paper is completed:
    const completePaperTitle = screen.getByText(/AI-Powered Microclimate Monitoring/i);
    expect(completePaperTitle).toBeInTheDocument();

    // It should have the Complete Paper badge:
    const completePaperBadges = screen.getAllByText('Complete Paper');
    expect(completePaperBadges.length).toBeGreaterThan(0);

    // Get the table row for proposal 39
    const row39 = completePaperTitle.closest('tr');
    expect(row39).not.toBeNull();

    // Verify row39 does NOT contain "Ongoing" as a track badge
    const badgesInRow39 = row39.querySelectorAll('span');
    const badgeTextsInRow39 = Array.from(badgesInRow39).map(b => b.textContent.trim());
    expect(badgeTextsInRow39).toContain('Complete Paper');
    expect(badgeTextsInRow39).not.toContain('Ongoing');

    // On the other hand, row 40 (the active ongoing proposal) DOES have the Ongoing badge
    const activeProposalTitle = screen.getByText(/Active IoT Irrigation Management System/i);
    const row40 = activeProposalTitle.closest('tr');
    const badgesInRow40 = row40.querySelectorAll('span');
    const badgeTextsInRow40 = Array.from(badgesInRow40).map(b => b.textContent.trim());
    expect(badgeTextsInRow40).toContain('Proposal');
    expect(badgeTextsInRow40).toContain('Ongoing');
  });

  it('filters completed papers correctly into the Complete Papers tab and out of Ongoing tab', () => {
    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    // Complete Papers tab should show count 1
    const completePaperTab = screen.getByRole('button', { name: /Complete Papers/i });
    expect(completePaperTab).toHaveTextContent('1');

    // Ongoing tab should show count 2 (proposal 40 and proposal 42)
    const ongoingTab = screen.getByRole('button', { name: /^Ongoing/i });
    expect(ongoingTab).toHaveTextContent('2');

    // Click Complete Papers tab
    fireEvent.click(completePaperTab);
    expect(screen.getByText(/AI-Powered Microclimate Monitoring/i)).toBeInTheDocument();
    expect(screen.queryByText(/Active IoT Irrigation Management System/i)).not.toBeInTheDocument();

    // Click Ongoing tab
    fireEvent.click(ongoingTab);
    expect(screen.queryByText(/AI-Powered Microclimate Monitoring/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Active IoT Irrigation Management System/i)).toBeInTheDocument();
    expect(screen.getByText(/Smart Aquaponics Monitoring System/i)).toBeInTheDocument();
  });

  it('never lists a complete paper as Ongoing, even one stored as a draft and flagged on-going', () => {
    researchRows = [
      ...mockProposals,
      {
        id: 145, title: 'Presented paper flagged on-going', submission_type: 'complete_paper',
        stage: 'draft', status: 'draft', display_stage: 'presented', progress_percent: 0, is_ongoing: 1,
      },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    const ongoingTab = screen.getByRole('button', { name: /^Ongoing/i });
    expect(ongoingTab).toHaveTextContent('2');
    fireEvent.click(ongoingTab);
    expect(screen.queryByText('Presented paper flagged on-going')).not.toBeInTheDocument();

    // Not Completed yet, so it is listed under All Research, not Complete Papers.
    fireEvent.click(screen.getByRole('button', { name: /Complete Papers/i }));
    expect(screen.queryByText('Presented paper flagged on-going')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /All Research/i }));
    expect(screen.queryByText('Presented paper flagged on-going')).not.toBeInTheDocument();
  });

  it('counts a presented draft proposal with Ongoing status in the Ongoing tab and table, without a Presented tag', () => {
    researchRows = [
      ...mockProposals,
      {
        id: 146, title: 'Pedal generator proposal', submission_type: 'proposal',
        stage: 'draft', status: 'draft', display_stage: 'ongoing', research_status: 'ongoing',
        progress_percent: 0, has_presentation: 1,
      },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    // Same rule as the Status filter: the two ongoing fixtures plus this one.
    const ongoingTab = screen.getByRole('button', { name: /^Ongoing/i });
    expect(ongoingTab).toHaveTextContent('3');
    fireEvent.click(ongoingTab);

    const row = screen.getByText('Pedal generator proposal').closest('tr');
    expect(within(row).getByText('Ongoing', { exact: true })).toBeInTheDocument();
    expect(row).not.toHaveTextContent('Presented');
  });

  it('never tags a proposal Presented for presenting at its own hearing', () => {
    researchRows = [
      { id: 146, title: 'Pedal generator proposal', submission_type: 'proposal',
        stage: 'research_hearing', status: 'under_review', progress_percent: 0, has_presentation: 1 },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    const row = screen.getByText('Pedal generator proposal').closest('tr');
    expect(row).not.toHaveTextContent('Presented');
  });

  it('lists no complete paper in All Research until its In-House Review is Completed', () => {
    const paper = { submission_type: 'complete_paper', status: 'under_review', progress_percent: 0, has_presentation: 1, has_publication: 1 };
    researchRows = [
      { ...paper, id: 147, title: 'Paper in review', stage: 'review_completed', research_status: 'review_completed' },
      { ...paper, id: 148, title: 'Saved paper', stage: 'draft', status: 'draft', research_status: 'draft' },
      { ...paper, id: 149, title: 'Completed paper', stage: 'completed', status: 'completed', research_status: 'presented_published' },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    expect(screen.getByRole('button', { name: /^All Research/i })).toHaveTextContent('1');
    expect(screen.queryByText('Paper in review')).not.toBeInTheDocument();
    expect(screen.queryByText('Saved paper')).not.toBeInTheDocument();
    expect(screen.getByText('Completed paper').closest('tr')).toHaveTextContent('Presented & Published');
  });

  it('lets an admin request an update on a presented draft proposal, but not on a rejected one', () => {
    Object.assign(mockUser, { role: 'admin', instructor_id: null });
    researchRows = [
      { id: 146, title: 'Pedal generator proposal', submission_type: 'proposal',
        stage: 'draft', status: 'draft', display_stage: 'ongoing', research_status: 'ongoing', progress_percent: 0 },
      { id: 147, title: 'Rejected proposal', submission_type: 'proposal',
        stage: 'rejected', status: 'rejected', progress_percent: 0 },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    const ongoing = screen.getByText('Pedal generator proposal').closest('tr');
    expect(within(ongoing).getByRole('button', { name: /request update/i })).toBeInTheDocument();
    const rejected = screen.getByText('Rejected proposal').closest('tr');
    expect(within(rejected).queryByRole('button', { name: /request update/i })).toBeNull();
  });

  it.each([
    ['draft', false], ['submitted', false], ['in_house_review', false], ['completed', true],
  ])('a paper at %s is listed under Complete Papers: %s', (stage, listed) => {
    researchRows = [
      { id: 601, title: 'Approved proposal', submission_type: 'proposal', stage: 'approved', status: 'approved', research_status: 'approved' },
      { id: 602, title: 'Its complete paper', submission_type: 'complete_paper', stage, status: stage, research_status: stage, parent_proposal_id: 601 },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    const papersTab = screen.getByRole('button', { name: /Complete Papers/i });
    expect(papersTab).toHaveTextContent(listed ? '1' : '0');
    fireEvent.click(papersTab);
    if (listed) expect(screen.getByText('Its complete paper')).toBeInTheDocument();
    else expect(screen.queryByText('Its complete paper')).not.toBeInTheDocument();
  });

  it('lists a paper under Complete Papers only once its In-House Review is Completed', () => {
    const paper = { submission_type: 'complete_paper', stage: 'completed', status: 'completed', progress_percent: 100 };
    researchRows = [
      ...mockProposals,
      { ...paper, id: 101, title: 'Paper with a presentation', research_status: 'presented', has_presentation: 1 },
      { ...paper, id: 102, title: 'Paper with a publication', research_status: 'published', has_publication: 1 },
      { ...paper, id: 103, title: 'Paper with both outputs', research_status: 'presented_published', has_publication: 1, has_presentation: 1 },
      { ...paper, id: 104, title: 'Accepted paper', research_status: 'completed' },
      { id: 105, title: 'Saved paper', submission_type: 'complete_paper', stage: 'draft', status: 'draft', research_status: 'draft' },
    ];

    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    const count = label => screen.getAllByText(label).find(element => element.closest('.summary-card'))
      ?.closest('.summary-card')?.querySelector('.dashboard-tile__value');
    // All Research: the three unfinished proposals count; the completed one and the papers do not.
    expect(count('Proposals')).toHaveTextContent('3');
    expect(count('Proposals').closest('a')).toHaveAttribute('href', '/research?type=proposal');
    expect(screen.queryByRole('button', { name: /In-House Review/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Complete Papers/i }));
    expect(screen.queryByText('Saved paper')).not.toBeInTheDocument();
    expect(screen.queryByText('Drafts')).not.toBeInTheDocument();
    expect(count('Presented')).toHaveTextContent('1');
    expect(count('Published')).toHaveTextContent('1');
    expect(count('Presented & Published')).toHaveTextContent('1');
    // The accepted paper and the completed proposal.
    expect(count('Completed')).toHaveTextContent('2');
    expect(screen.queryAllByText('Proposals').find(element => element.closest('.summary-card'))).toBeUndefined();
    expect(within(screen.getByText('Paper with both outputs').closest('tr')).getByText('Presented & Published')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Filter by Status: All Statuses'));
    expect(screen.queryByRole('option', { name: /^(Draft|Saved)/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /^Presented & Published/ }));
    expect(screen.getByText('Paper with both outputs')).toBeInTheDocument();
    expect(screen.queryByText('Paper with a publication')).not.toBeInTheDocument();
    expect(screen.queryByText('Paper with a presentation')).not.toBeInTheDocument();
  });

  it('counts a project once, and keeps a proposal as a proposal until its In-House Review is finished', () => {
    researchRows = [
      { id: 201, title: 'Finished project', submission_type: 'proposal', stage: 'completed', status: 'completed', progress_percent: 100, research_status: 'completed', has_accepted_paper: 1 },
      { id: 202, title: 'Its accepted paper', submission_type: 'complete_paper', stage: 'completed', status: 'completed', progress_percent: 100, research_status: 'completed', parent_proposal_id: 201 },
      { id: 203, title: 'Finished project without a paper', submission_type: 'proposal', stage: 'completed', status: 'completed', progress_percent: 100, research_status: 'completed' },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    const papersTab = screen.getByRole('button', { name: /Complete Papers/i });
    expect(papersTab).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /^Proposals/i })).toHaveTextContent('1');
    fireEvent.click(papersTab);
    expect(screen.getByText('Its accepted paper')).toBeInTheDocument();
    expect(screen.queryByText('Finished project without a paper')).not.toBeInTheDocument();
    expect(screen.queryByText('Finished project')).not.toBeInTheDocument();
    // No accepted paper yet, so it is still a proposal.
    fireEvent.click(screen.getByRole('button', { name: /^Proposals/i }));
    expect(screen.getByText('Finished project without a paper')).toBeInTheDocument();
  });

  it('lists a proposal as its accepted paper alone, on every tab', () => {
    researchRows = [
      { id: 301, title: 'Approved project', submission_type: 'proposal', stage: 'ongoing', status: 'ongoing', research_status: 'ongoing', is_ongoing: 1, has_accepted_paper: 1 },
      { id: 302, title: 'Its accepted paper', submission_type: 'complete_paper', stage: 'completed', status: 'completed', progress_percent: 100, research_status: 'completed', parent_proposal_id: 301 },
      { id: 303, title: 'Project still being written up', submission_type: 'proposal', stage: 'ongoing', status: 'ongoing', research_status: 'ongoing', is_ongoing: 1 },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /^All Research/i })).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /^Proposals/i })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /^Ongoing/i })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /Complete Papers/i })).toHaveTextContent('1');
    // One study, one row: All Research lists the paper, not the proposal too.
    expect(screen.queryByText('Approved project')).not.toBeInTheDocument();
    expect(screen.getByText('Its accepted paper')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Proposals/i }));
    expect(screen.getByText('Project still being written up')).toBeInTheDocument();
    expect(screen.queryByText('Approved project')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Ongoing/i }));
    expect(screen.getByText('Project still being written up')).toBeInTheDocument();
    expect(screen.queryByText('Approved project')).not.toBeInTheDocument();
  });

  it('keeps an approved proposal out of Ongoing until it is marked Ongoing', () => {
    researchRows = [
      { id: 401, title: 'Approved, not started', submission_type: 'proposal', stage: 'approved', status: 'approved', research_status: 'approved' },
      { id: 402, title: 'Marked ongoing', submission_type: 'proposal', stage: 'ongoing', status: 'ongoing', research_status: 'ongoing' },
    ];
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /^Ongoing/i })).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: /^Ongoing/i }));
    expect(screen.getByText('Marked ongoing')).toBeInTheDocument();
    expect(screen.queryByText('Approved, not started')).not.toBeInTheDocument();
  });

  it('paginates after 25 matching records and resets the page when the filter changes', () => {
    researchRows = Array.from({ length: 26 }, (_, index) => ({
      id: index + 100,
      title: index < 25 ? `Retained paper ${index + 1}` : 'Last paper',
      submission_type: 'complete_paper',
      stage: 'completed',
    }));

    render(<MemoryRouter initialEntries={['/research?type=complete_paper']}><OngoingResearch /></MemoryRouter>);
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Showing 1–25 of 26 complete papers')).toBeInTheDocument();
    expect(screen.queryByText('Last paper')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByText('Showing 26 of 26 complete papers')).toBeInTheDocument();
    expect(screen.getByText('Last paper')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '50' } });
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
    expect(screen.getByText('Retained paper 1')).toBeInTheDocument();
    expect(screen.getByText('Last paper')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    fireEvent.change(screen.getByPlaceholderText(/Search title or author/), { target: { value: 'Retained' } });
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1–25 of 25 complete papers')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Search title or author/), { target: { value: '' } });
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  });

  it('adds a page after row 100 when 100 rows per page is selected', () => {
    researchRows = Array.from({ length: 101 }, (_, index) => ({
      id: index + 100,
      title: `Research paper ${index + 1}`,
      submission_type: 'complete_paper',
      stage: 'completed',
    }));

    render(<MemoryRouter initialEntries={['/research?type=complete_paper']}><OngoingResearch /></MemoryRouter>);
    expect(screen.getByText('Page 1 of 5')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '100' } });

    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByText('Research paper 100')).toBeInTheDocument();
    expect(screen.queryByText('Research paper 101')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Research paper 101')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });

  it('labels only research outputs backed by official records', () => {
    researchRows = [...mockProposals, {
      id: 103,
      title: 'Completed paper without outcomes',
      submission_type: 'complete_paper',
      stage: 'completed',
      status: 'completed',
    }];
    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Complete Papers/i }));

    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    const completedPaper = screen.getByText(/AI-Powered Microclimate Monitoring/i);
    const row = completedPaper.closest('tr');
    expect(row).not.toBeNull();
    expect(row).toHaveTextContent('Complete Paper');
    expect(row).toHaveTextContent('Published');
    expect(row).not.toHaveTextContent('Technology Transferred');
    expect(row).toHaveTextContent('Commercialized');
    expect(row).not.toHaveTextContent('Accepted as Completed Research');
    expect(row.querySelector('[aria-label="Research outcomes"]')).toBeInTheDocument();
    const standalonePaper = screen.getByText('Completed paper without outcomes').closest('tr');
    // A complete paper's Status badge uses the Status filter's label.
    expect(within(standalonePaper).getByText('Completed', { exact: true })).toBeInTheDocument();
    expect(standalonePaper).not.toHaveTextContent('Accepted as Completed Research');
    expect(within(standalonePaper).queryByLabelText('Research outcomes')).not.toBeInTheDocument();
  });

  it('only shows Tagged as Co-Author badge when the user is genuinely a tagged co-author', () => {
    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    // Proposal 41 (Aljon Abines is lead, no co-authors):
    // Should NOT have "Tagged as Co-Author" badge!
    const row41Title = screen.getByText(/Solar-Powered Cold Storage for Smallholder/i);
    const row41 = row41Title.closest('tr');
    expect(row41).not.toBeNull();
    const row41Text = row41.textContent;
    expect(row41Text).not.toContain('Tagged as Co-Author');
    expect(row41Text).not.toContain('Lead Author');

    // Proposal 42 (Aljon Abines is lead, Greg Campos is co-author):
    // SHOULD have "Tagged as Co-Author" badge!
    const row42Title = screen.getByText(/Smart Aquaponics Monitoring System/i);
    const row42 = row42Title.closest('tr');
    expect(row42).not.toBeNull();
    const row42Text = row42.textContent;
    expect(row42Text).toContain('Tagged as Co-Author');
  });

  it('lists complete papers with their lead author from the Research Output menu', () => {
    const paper = { submission_type: 'complete_paper', stage: 'completed', status: 'completed', progress_percent: 100, instructor_id: 57 };
    researchRows = [
      ...mockProposals,
      // The roster's lead can differ from the record owner (first_name/last_name).
      { ...paper, id: 301, title: 'Paper led by a promoted author', first_name: 'Daniel', last_name: 'Amida', lead_author_name: 'Maria Santos' },
      { ...paper, id: 302, title: 'Paper with no roster lead', first_name: 'Greg', last_name: 'Campos' },
    ];

    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    expect(screen.getByRole('columnheader', { name: 'Lead Author' })).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Filter by Pathway: All Pathways'));
    fireEvent.click(screen.getByRole('option', { name: /Complete Paper/ }));

    expect(screen.queryByText('Smart Aquaponics Monitoring System')).not.toBeInTheDocument();
    const promoted = screen.getByText('Paper led by a promoted author').closest('tr');
    expect(within(promoted).getByText('Maria Santos')).toBeInTheDocument();
    expect(within(promoted).queryByText('Daniel Amida')).not.toBeInTheDocument();
    expect(within(screen.getByText('Paper with no roster lead').closest('tr')).getByText('Greg Campos')).toBeInTheDocument();
  });

  it('renders Research Output action button for Complete Paper rows and excludes it for incomplete proposals', () => {
    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    // Proposal 39 is a Complete Paper (stage: completed, progress: 100%)
    const row39Title = screen.getByText(/AI-Powered Microclimate Monitoring/i);
    const row39 = row39Title.closest('tr');
    expect(row39).not.toBeNull();
    expect(row39.textContent).toContain('Research Output');

    // Proposal 40 is Ongoing (stage: ongoing, progress: 50%) -> should NOT have Research Output button
    const row40Title = screen.getByText(/Active IoT Irrigation Management System/i);
    const row40 = row40Title.closest('tr');
    expect(row40).not.toBeNull();
    expect(row40.textContent).not.toContain('Research Output');
  });

  it('offers Research Output on completed papers, and lists none still saved or in review', () => {
    const paper = { submission_type: 'complete_paper', stage: 'completed', status: 'completed', progress_percent: 100, instructor_id: 38, first_name: 'Greg', last_name: 'Campos' };
    researchRows = [
      { ...paper, id: 401, title: 'Presented complete paper', research_status: 'presented', has_presentation: 1 },
      { ...paper, id: 402, title: 'Published complete paper', research_status: 'published', has_publication: 1 },
      { ...paper, id: 403, title: 'Unfinished draft paper', stage: 'draft', status: 'draft', progress_percent: 0 },
      { ...paper, id: 404, title: 'Paper under in-house review', stage: 'in_house_review', status: 'under_review', progress_percent: 0 },
    ];

    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);

    for (const title of ['Presented complete paper', 'Published complete paper']) {
      expect(screen.getByText(title).closest('tr').textContent).toContain('Research Output');
    }
    for (const title of ['Unfinished draft paper', 'Paper under in-house review']) {
      expect(screen.queryByText(title)).not.toBeInTheDocument();
    }
  });

  it('hides Research Output from a faculty co-author, but not from the lead or ORME', () => {
    const paper = { submission_type: 'complete_paper', stage: 'completed', status: 'completed', progress_percent: 100, research_status: 'presented', has_presentation: 1 };
    researchRows = [
      { ...paper, id: 501, title: 'Paper I lead', instructor_id: 38 },
      { ...paper, id: 502, title: 'Paper I co-author', instructor_id: 57, co_author_instructor_ids: '38', co_authors: 'Greg Campos' },
    ];
    const { unmount } = render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    expect(screen.getByText('Paper I lead').closest('tr').textContent).toContain('Research Output');
    expect(screen.getByText('Paper I co-author').closest('tr').textContent).not.toContain('Research Output');
    unmount();

    Object.assign(mockUser, { role: 'admin', instructor_id: null });
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    expect(screen.getByText('Paper I co-author').closest('tr').textContent).toContain('Research Output');
  });

  it('allows faculty to edit their own active proposal', () => {
    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    const ownedActiveRow = screen.getByText(/Active IoT Irrigation Management System/i).closest('tr');
    const editLink = Array.from(ownedActiveRow.querySelectorAll('a')).find(link => link.textContent.includes('Edit'));
    expect(editLink).toHaveAttribute('href', '/research/40/edit');

    const unownedRow = screen.getByText(/Solar-Powered Cold Storage for Smallholder/i).closest('tr');
    expect(unownedRow.textContent).not.toContain('Edit');
  });

  it('hides Edit from faculty while their research is with ORME or closed, but not from an admin', () => {
    const own = (id, title, stage) => ({ id, title, submission_type: 'proposal', stage, status: stage,
      progress_percent: 0, instructor_id: 38, first_name: 'Greg', last_name: 'Campos' });
    researchRows = [
      own(150, 'My draft', 'draft'),
      own(151, 'My revision', 'revision'),
      own(152, 'My submitted proposal', 'submitted'),
      own(153, 'My proposal in hearing', 'research_hearing'),
      own(154, 'My rejected proposal', 'rejected'),
    ];
    const editOf = (title) => within(screen.getByText(title).closest('tr')).queryByRole('link', { name: /edit/i });

    const { unmount } = render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    expect(editOf('My draft')).toBeInTheDocument();
    expect(editOf('My revision')).toBeInTheDocument();
    expect(editOf('My submitted proposal')).toBeNull();
    expect(editOf('My proposal in hearing')).toBeNull();
    expect(editOf('My rejected proposal')).toBeNull();
    unmount();

    Object.assign(mockUser, { role: 'admin', instructor_id: null });
    render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    expect(editOf('My submitted proposal')).toBeInTheDocument();
  });

  it('sends Request Update inline without navigating away from the research page', async () => {
    Object.assign(mockUser, { role: 'admin', instructor_id: null });

    render(
      <MemoryRouter initialEntries={['/research?type=proposal']}>
        <OngoingResearch />
      </MemoryRouter>
    );

    const targetRow = screen.getByText(/Active IoT Irrigation Management System/i).closest('tr');
    fireEvent.click(Array.from(targetRow.querySelectorAll('button')).find(button => button.textContent.includes('Request Update')));

    expect(screen.getByRole('dialog', { name: /request research progress update/i })).toBeInTheDocument();
    expect(screen.getByText('Active IoT Irrigation Management System', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /request update/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/message.*instructions/i), {
      target: { value: 'Please provide the latest milestone report.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => {
      expect(mockRequestUpdate).toHaveBeenCalledWith(40, {
        message: 'Please provide the latest milestone report.',
      });
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Update request sent.');
  });

  it('keeps ways-forward oversight out of the research registry', () => {
    Object.assign(mockUser, { role: 'admin', instructor_id: null });

    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    expect(screen.queryByRole('columnheader', { name: 'Planned Ways Forward' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Planned Way Forward')).not.toBeInTheDocument();
    expect(screen.getByText(/AI-Powered Microclimate Monitoring/i).closest('tr')).toHaveTextContent('Greg Campos');
    expect(screen.getByText(/Active IoT Irrigation Management System/i)).toBeInTheDocument();
  });

  it('lets administrators filter research by academic rank', () => {
    Object.assign(mockUser, { role: 'admin', instructor_id: null });

    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Academic Rank'), {
      target: { value: 'Instructor II' },
    });

    const matchingTitle = screen.getByText(/Active IoT Irrigation Management System/i);
    expect(matchingTitle.closest('tr')).toHaveTextContent('Instructor II');
    expect(screen.queryByText(/AI-Powered Microclimate Monitoring/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Solar-Powered Cold Storage/i)).not.toBeInTheDocument();
  });

  describe('campus and department filters', () => {
    const PLACES = {
      39: { campus: 'Tanauan', department: 'Engineering Department' },
      40: { campus: 'Tanauan', department: 'Education Department' },
      41: { campus: 'Main', department: 'Engineering Department' },
      42: { campus: 'Main', department: 'Technology Department' },
    };
    const renderAsAdmin = () => {
      researchRows = mockProposals.map(p => ({ ...p, ...PLACES[p.id] }));
      Object.assign(mockUser, { role: 'admin', instructor_id: null });
      render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
    };
    const options = (label) => within(screen.getByLabelText(label)).getAllByRole('option').map(o => o.textContent);

    it('filters research by campus', () => {
      renderAsAdmin();
      expect(options('Campus')).toEqual(['All Campuses', 'Main', 'Tanauan']);

      fireEvent.change(screen.getByLabelText('Campus'), { target: { value: 'Main' } });

      expect(screen.getByText(/Solar-Powered Cold Storage/i)).toBeInTheDocument();
      expect(screen.getByText(/Smart Aquaponics Monitoring System/i)).toBeInTheDocument();
      expect(screen.queryByText(/AI-Powered Microclimate Monitoring/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Active IoT Irrigation Management System/i)).not.toBeInTheDocument();
    });

    it('filters research by department, across campuses', () => {
      renderAsAdmin();
      fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'Engineering Department' } });

      expect(screen.getByText(/AI-Powered Microclimate Monitoring/i)).toBeInTheDocument();
      expect(screen.getByText(/Solar-Powered Cold Storage/i)).toBeInTheDocument();
      expect(screen.queryByText(/Active IoT Irrigation Management System/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Smart Aquaponics Monitoring System/i)).not.toBeInTheDocument();
    });

    it('offers only the chosen campus\'s departments and clears one that does not belong', () => {
      renderAsAdmin();
      fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'Education Department' } });
      fireEvent.change(screen.getByLabelText('Campus'), { target: { value: 'Main' } });

      expect(options('Department')).toEqual(['All Departments', 'Engineering Department', 'Technology Department']);
      expect(screen.getByLabelText('Department')).toHaveValue('all');
      expect(screen.getByText(/Solar-Powered Cold Storage/i)).toBeInTheDocument();
      expect(screen.getByText(/Smart Aquaponics Monitoring System/i)).toBeInTheDocument();
    });

    const card = (label) => screen.getByText(label, { selector: '.dashboard-tile__label' })
      .parentElement.querySelector('.dashboard-tile__value').textContent;

    it('makes the summary cards follow the filters', () => {
      renderAsAdmin();
      expect(card('Total')).toBe('4');

      fireEvent.change(screen.getByLabelText('Campus'), { target: { value: 'Main' } });
      expect(card('Total')).toBe('2');
      expect(card('Submitted')).toBe('1');
      expect(card('Ongoing')).toBe('1');
      expect(card('Completed')).toBe('0');

      fireEvent.change(screen.getByPlaceholderText('Search title or author…'), { target: { value: 'Aquaponics' } });
      expect(card('Total')).toBe('1');
      expect(card('Ongoing')).toBe('1');
      expect(card('Submitted')).toBe('0');
    });

    it('leaves the status filter out of the status cards', () => {
      researchRows = mockProposals.map(p => ({ ...p, ...PLACES[p.id] }));
      Object.assign(mockUser, { role: 'admin', instructor_id: null });
      render(<MemoryRouter initialEntries={['/research?status=ongoing']}><OngoingResearch /></MemoryRouter>);

      expect(screen.queryByText(/Solar-Powered Cold Storage/i)).not.toBeInTheDocument();
      expect(card('Total')).toBe('4');
      expect(card('Submitted')).toBe('1');
      expect(card('Ongoing')).toBe('2');
    });

    it('is not shown to faculty, who only see their own research', () => {
      render(<MemoryRouter><OngoingResearch /></MemoryRouter>);
      expect(screen.queryByLabelText('Campus')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Department')).not.toBeInTheDocument();
    });
  });
});
