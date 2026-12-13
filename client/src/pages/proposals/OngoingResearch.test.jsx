import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
    submission_type: 'proposal',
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

vi.mock('../../hooks/useFetch.js', () => ({
  useFetch: () => ({
    data: { data: mockProposals },
    loading: false,
    error: null,
    refetch: vi.fn()
  })
}));

describe('OngoingResearch UI and Badging', () => {
  beforeEach(() => {
    Object.assign(mockUser, {
      id: 30, instructor_id: 38, role: 'faculty', first_name: 'Greg', last_name: 'Campos',
    });
    mockRequestUpdate.mockReset();
    mockRequestUpdate.mockResolvedValue({ data: { message: 'Update request sent.' } });
    mockListPublications.mockReset().mockResolvedValue({ data: { data: [], meta: { total: 0, last_page: 0 } } });
    mockListOutputs.mockReset().mockResolvedValue({ data: { data: [], counts: { presentation: 0 }, meta: { total: 0, last_page: 0 } } });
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
    fireEvent.click(screen.getByTitle('Filter by Pathway: Research Output'));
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
    fireEvent.click(screen.getByTitle('Filter by Pathway: Research Output'));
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

  it('labels only research outputs backed by official records', () => {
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
    expect(row42Text).toContain('Lead Author');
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
});
