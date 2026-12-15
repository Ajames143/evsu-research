import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Reviews from './Reviews.jsx';

const mockUser = vi.hoisted(() => ({ id: 43, role: 'coordinator', first_name: 'James', last_name: 'Pedrera' }));
const fetched = vi.hoisted(() => []);

vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: mockUser }) }));
vi.mock('../config/features.js', () => ({ FEATURES: { evaluatorScoring: false } }));

const assignment = {
  id: 8, proposal_id: 42, stage: 'research_hearing', round: 1, status: 'pending', due_date: null,
  title: 'Portable Pedal-Operated Generator', submission_type: 'proposal', cycle_year: 2026, quarter: 1,
  overdue: false, total_score: null,
};

vi.mock('../hooks/useFetch.js', () => ({
  useFetch: (url) => {
    fetched.push(url);
    if (url?.startsWith('/reviews/my-assignments')) {
      return { data: { data: [assignment], meta: { total: 1, page: 1, per_page: 25, total_pages: 1 } }, loading: false, error: null, refetch: vi.fn() };
    }
    return { data: { data: [], counts: {}, meta: { total: 0 } }, loading: false, error: null, refetch: vi.fn() };
  },
}));

const renderAt = (path) => render(<MemoryRouter initialEntries={[path]}><Reviews /></MemoryRouter>);

beforeEach(() => {
  fetched.length = 0;
  mockUser.role = 'coordinator';
});

describe('Reviews — panel assignments with scoring hidden', () => {
  it('shows a coordinator their panel seats at ?tab=mine, linking to the research without a score sheet', () => {
    renderAt('/reviews?tab=mine');

    expect(screen.getByRole('heading', { name: 'My Panel Assignments' })).toBeInTheDocument();
    const row = screen.getByText('Portable Pedal-Operated Generator').closest('tr');
    expect(within(row).getByRole('link', { name: /view research/i })).toHaveAttribute('href', '/research/42');
    expect(within(row).queryByRole('button', { name: /score/i })).toBeNull();
    expect(within(row).getByRole('button', { name: /decline/i })).toBeInTheDocument();
  });

  it('keeps a coordinator on the submissions view without ?tab=mine', () => {
    renderAt('/reviews?view=submissions');
    expect(screen.queryByRole('heading', { name: 'My Panel Assignments' })).toBeNull();
    expect(fetched.some(url => url?.startsWith('/reviews/my-assignments'))).toBe(false);
  });

  it('shows a director (not a chair) their panel seats at /reviews', () => {
    mockUser.role = 'director';
    renderAt('/reviews');
    expect(screen.getByRole('heading', { name: 'My Panel Assignments' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view research/i })).toHaveAttribute('href', '/research/42');
  });
});
