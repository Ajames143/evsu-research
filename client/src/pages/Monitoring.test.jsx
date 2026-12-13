import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { useFetch } from '../hooks/useFetch.js';
import Monitoring from './Monitoring.jsx';

const { refetchList, refetchSummary } = vi.hoisted(() => ({
  refetchList: vi.fn(),
  refetchSummary: vi.fn(),
}));

vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { role: 'monitoring_viewer' } }),
}));

vi.mock('../hooks/useFetch.js', () => ({
  useFetch: vi.fn((endpoint) => ({
    data: endpoint === '/monitoring' ? {
      data: [{
        id: 39,
        title: 'Microclimate Monitoring',
        first_name: 'Greg',
        last_name: 'Campos',
        submission_type: 'proposal',
        stage: 'completed',
        future_plan_pathways: '["policy_utilization"]',
      }],
    } : { campuses: ['Main'], departments: ['Engineering'] },
    loading: false,
    refetch: endpoint === '/monitoring' ? refetchList : refetchSummary,
  })),
}));

it('shows planned pathways for each submission and requests filtered rows and totals', () => {
  render(<MemoryRouter><Monitoring /></MemoryRouter>);

  const header = screen.getByRole('columnheader', { name: 'Planned Ways Forward' });
  const row = screen.getByText('Microclimate Monitoring').closest('tr');
  expect(row).toHaveTextContent('Greg Campos');
  expect(screen.getByRole('link', { name: 'Open submission: Microclimate Monitoring' }))
    .toHaveAttribute('href', '/monitoring/projects/39');
  expect(row.cells[header.cellIndex]).toHaveTextContent('Policy Development / Utilization');

  fireEvent.change(screen.getByLabelText('Planned Way Forward'), {
    target: { value: 'policy_utilization' },
  });
  const filter = expect.objectContaining({ planned_pathway: 'policy_utilization' });
  expect(useFetch).toHaveBeenCalledWith('/monitoring', filter);
  expect(useFetch).toHaveBeenCalledWith('/monitoring/summary', filter);

  fireEvent.click(screen.getByRole('button', { name: 'Campus' }));
  fireEvent.click(screen.getByLabelText('Main'));
  fireEvent.click(screen.getByRole('button', { name: 'Department' }));
  fireEvent.click(screen.getByLabelText('Engineering'));
  const locations = expect.objectContaining({ campus: ['Main'], department: ['Engineering'] });
  expect(useFetch).toHaveBeenCalledWith('/monitoring', locations);
  expect(useFetch).toHaveBeenCalledWith('/monitoring/summary', locations);
});

it('refreshes both the table and the summary metrics', () => {
  render(<MemoryRouter><Monitoring /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(refetchList).toHaveBeenCalledOnce();
  expect(refetchSummary).toHaveBeenCalledOnce();
});
