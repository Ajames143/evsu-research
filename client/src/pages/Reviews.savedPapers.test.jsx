import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Reviews from './Reviews.jsx';

const mockUser = vi.hoisted(() => ({ id: 46, role: 'admin' }));
const { mockChangeStatus, mockRefetch } = vi.hoisted(() => ({
  mockChangeStatus: vi.fn().mockResolvedValue({ data: {} }),
  mockRefetch: vi.fn(),
}));

vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: mockUser }) }));
vi.mock('../config/features.js', () => ({ FEATURES: { evaluatorScoring: false } }));
vi.mock('../api/proposalsApi.js', () => ({ proposalsApi: { changeStatus: mockChangeStatus } }));

const rows = [
  { id: 75, title: "Mathy's Quest", submission_type: 'complete_paper', stage: 'draft', status: 'draft',
    submitted_at: null, first_name: 'Jasten', last_name: 'Treceñe', department: 'CS' },
  { id: 83, title: 'Web-Based Farming Management System', submission_type: 'complete_paper', stage: 'review_completed',
    status: 'under_review', submitted_at: '2023-03-01', first_name: 'Jasten', last_name: 'Treceñe', department: 'CS' },
];

vi.mock('../hooks/useFetch.js', () => ({
  useFetch: () => ({
    data: { data: rows, counts: { all_count: 2, saved_count: 1, in_house_count: 1 }, meta: { total: 2, page: 1, per_page: 25, total_pages: 1 } },
    loading: false, error: null, refetch: mockRefetch,
  }),
}));

function ResearchPage() {
  const { search } = useLocation();
  return <h1>Research page {search}</h1>;
}

const renderPage = () => render(
  <MemoryRouter initialEntries={['/reviews?view=submissions']}>
    <Routes>
      <Route path="/reviews" element={<Reviews />} />
      <Route path="/research" element={<ResearchPage />} />
    </Routes>
  </MemoryRouter>,
);

beforeEach(() => {
  mockUser.role = 'admin';
  mockChangeStatus.mockClear();
  mockRefetch.mockClear();
});

describe('Hearing & In-House Submissions — saved papers', () => {
  it('lists a saved paper as Saved with a Saved Papers filter, and lets ORME accept it directly', async () => {
    renderPage();
    expect(screen.getByRole('button', { name: /Saved Papers/ })).toHaveTextContent('1');

    const saved = screen.getByText("Mathy's Quest").closest('tr');
    expect(within(saved).getByText('Saved')).toBeInTheDocument();
    expect(within(saved).queryByRole('button', { name: /decide/i })).toBeNull();
    // A reviewed paper keeps the usual outcome action.
    const reviewed = screen.getByText('Web-Based Farming Management System').closest('tr');
    expect(within(reviewed).getByRole('button', { name: /decide/i })).toBeInTheDocument();

    fireEvent.click(within(saved).getByRole('button', { name: /accept as completed research/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Accept$/ }));

    await waitFor(() => expect(mockChangeStatus).toHaveBeenCalledWith(75, 'approve', undefined));
    // The accepted paper is followed to Research › Complete Papers.
    expect(await screen.findByRole('heading', { name: 'Research page ?type=complete_paper' })).toBeInTheDocument();
  });

  it('shows a coordinator saved papers without the accept action', () => {
    mockUser.role = 'coordinator';
    renderPage();
    const saved = screen.getByText("Mathy's Quest").closest('tr');
    expect(within(saved).queryByRole('button', { name: /accept as completed research/i })).toBeNull();
  });
});
