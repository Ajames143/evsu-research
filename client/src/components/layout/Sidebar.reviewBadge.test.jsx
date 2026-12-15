import { render, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';

const { reviewsRefetch, queue, mine } = vi.hoisted(() => ({ reviewsRefetch: vi.fn(), queue: { all_count: 1 }, mine: { total: 0 } }));

vi.mock('../../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: { id: 46, role: 'admin' }, logout: vi.fn() }) }));
vi.mock('../../hooks/useFetch.js', () => ({
  useFetch: (url) => (url === '/reviews'
    ? { data: { counts: { ...queue } }, refetch: reviewsRefetch }
    : url?.startsWith('/reviews/my-assignments') ? { data: { meta: { ...mine } }, refetch: vi.fn() }
    : { data: null, refetch: vi.fn() }),
}));

const renderAt = path => render(<MemoryRouter initialEntries={[path]}><Sidebar /></MemoryRouter>);

beforeEach(() => { reviewsRefetch.mockClear(); });

describe('Sidebar — pending-review badge', () => {
  it('re-counts the queue when a proposal changes status anywhere', () => {
    renderAt('/dashboard');
    expect(reviewsRefetch).not.toHaveBeenCalled();
    act(() => { window.dispatchEvent(new CustomEvent('rmeims:proposal_updated', { detail: { id: 42 } })); });
    expect(reviewsRefetch).toHaveBeenCalledTimes(1);
  });

  it('re-counts the queue on opening the Hearing & In-House page', () => {
    renderAt('/reviews?view=submissions');
    expect(reviewsRefetch).toHaveBeenCalled();
    expect(screen.getByTitle('View Submissions')).toBeInTheDocument();
  });

  it('shows the waiting count on the Hearing & In-House group row, open or closed', () => {
    queue.all_count = 3;
    renderAt('/dashboard');
    const group = screen.getByRole('button', { name: /Hearing & In-House/ });
    expect(group).toHaveTextContent('3');
    expect(screen.getByTitle('3 items awaiting review')).toBeInTheDocument();
    queue.all_count = 1;
  });

  it('adds the counts as numbers, even when the API sends them as text', () => {
    queue.all_count = 1;
    mine.total = '0';
    renderAt('/dashboard');
    const group = screen.getByRole('button', { name: /Hearing & In-House/ });
    expect(group).toHaveTextContent(/^Hearing & In-House1$/);
    mine.total = 0;
  });
});
