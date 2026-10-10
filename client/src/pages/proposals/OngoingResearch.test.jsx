import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import OngoingResearch from './OngoingResearch.jsx';

// Mock useAuth
vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 30, instructor_id: 38, role: 'faculty', first_name: 'Greg', last_name: 'Campos' }
  })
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
    co_authors: 'Aljon Abines',
    is_ongoing: 0,
    has_tech_transfer: 0,
    has_policy: 0,
    has_commercialization: 0,
    has_publication: 0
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
    is_ongoing: 1,
    has_tech_transfer: 0,
    has_policy: 0,
    has_commercialization: 0,
    has_publication: 0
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

  it('renders Future Plans action button for Complete Paper rows and excludes it for incomplete proposals', () => {
    render(
      <MemoryRouter>
        <OngoingResearch />
      </MemoryRouter>
    );

    // Proposal 39 is a Complete Paper (stage: completed, progress: 100%)
    const row39Title = screen.getByText(/AI-Powered Microclimate Monitoring/i);
    const row39 = row39Title.closest('tr');
    expect(row39).not.toBeNull();
    expect(row39.textContent).toContain('Future Plans');

    // Proposal 40 is Ongoing (stage: ongoing, progress: 50%) -> should NOT have Future Plans button
    const row40Title = screen.getByText(/Active IoT Irrigation Management System/i);
    const row40 = row40Title.closest('tr');
    expect(row40).not.toBeNull();
    expect(row40.textContent).not.toContain('Future Plans');
  });
});
