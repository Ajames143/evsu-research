import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi, describe, beforeEach } from 'vitest';
import { useFetch } from '../hooks/useFetch.js';
import Monitoring from './Monitoring.jsx';

const { refetchList, refetchSummary, listTotal } = vi.hoisted(() => ({
  refetchList: vi.fn(),
  refetchSummary: vi.fn(),
  /** How many records the mocked table reports in total. */
  listTotal: { value: 40 },
}));

beforeEach(() => { listTotal.value = 40; });

vi.mock('../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { role: 'monitoring_viewer' } }),
}));

vi.mock('../hooks/useFetch.js', () => ({
  useFetch: vi.fn((endpoint, params) => ({
    data: endpoint === '/monitoring' ? {
      data: [{
        id: 39,
        title: 'Microclimate Monitoring',
        presentation_title: params?.track === 'presentation' ? 'Measuring the Local Microclimate' : undefined,
        first_name: 'Greg',
        last_name: 'Campos',
        submission_type: 'proposal',
        stage: 'completed',
        future_plan_pathways: '["policy_utilization"]',
      }],
      meta: { page: params?.page ?? 1, per_page: params?.per_page, total: listTotal.value, last_page: Math.ceil(listTotal.value / params?.per_page) },
    } : {
      campuses: ['Main'], departments: ['Engineering'],
      // The type-tab facet is asked without submission_type and stage, the stage facet without stage.
      totals: { total: params?.submission_type ? 1 : 45, proposals: 1, complete_papers: 44, ongoing: 2 },
      by_stage: params?.stage ? [] : [
        { stage: 'completed', submission_type: 'complete_paper', count: 24 },
        { stage: 'draft', submission_type: 'complete_paper', count: 18 },
        { stage: 'draft', submission_type: 'proposal', count: 1 },
      ],
    },
    loading: false,
    refetch: endpoint === '/monitoring' ? refetchList : refetchSummary,
  })),
}));

it('shows planned pathways for each submission and requests filtered rows and totals', () => {
  render(<MemoryRouter><Monitoring /></MemoryRouter>);

  const header = screen.getByRole('columnheader', { name: 'Planned Ways Forward' });
  const row = screen.getByText('Microclimate Monitoring').closest('tr');
  expect(row.cells[0]).toHaveTextContent(/^1$/);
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

it('continues numbering across pages', () => {
  render(<MemoryRouter initialEntries={['/monitoring?page=2']}><Monitoring /></MemoryRouter>);

  const row = screen.getByText('Microclimate Monitoring').closest('tr');
  expect(row.cells[0]).toHaveTextContent(/^26$/);
});

it('shows the page count and resets to page one when the page size changes', () => {
  render(<MemoryRouter initialEntries={['/monitoring?page=2&planned_pathway=policy_utilization']}>
    <Monitoring />
  </MemoryRouter>);

  const perPage = screen.getByRole('combobox', { name: 'Rows per page' });
  expect(perPage).toHaveValue('25');
  expect(Array.from(perPage.options, option => option.value)).toEqual(['25', '50', '100']);
  expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();

  fireEvent.change(perPage, { target: { value: '50' } });
  expect(useFetch).toHaveBeenCalledWith('/monitoring', {
    planned_pathway: 'policy_utilization', per_page: 50,
  });
  expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Next page' })).not.toBeInTheDocument();

  fireEvent.change(perPage, { target: { value: '25' } });
  expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
});

it('hides the pagination footer at 25 records or fewer', () => {
  listTotal.value = 25;
  render(<MemoryRouter><Monitoring /></MemoryRouter>);
  expect(screen.queryByRole('combobox', { name: 'Rows per page' })).not.toBeInTheDocument();
  expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
});

it('pages past 100 records even at 100 rows per page', () => {
  listTotal.value = 130;
  render(<MemoryRouter><Monitoring /></MemoryRouter>);
  expect(screen.getByText('Page 1 of 6')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '100' } });
  expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
});

it('refreshes both the table and the summary metrics', () => {
  render(<MemoryRouter><Monitoring /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(refetchList).toHaveBeenCalledOnce();
  // The summary tiles, plus the two faceted summaries behind the stage and tab counts.
  expect(refetchSummary).toHaveBeenCalledTimes(3);
});

describe('filter layout', () => {
  it('shows type tabs with counts that ignore the type filter', () => {
    render(<MemoryRouter initialEntries={['/monitoring?submission_type=proposal']}><Monitoring /></MemoryRouter>);
    const tab = (name) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
    expect(tab('All Research')).toHaveTextContent('45');
    expect(tab('Proposals')).toHaveTextContent('1');
    expect(tab('Complete Papers')).toHaveTextContent('44');
    expect(tab('Ongoing')).toHaveTextContent('2');
    expect(tab('Proposals')).toHaveAttribute('aria-pressed', 'true');
    expect(useFetch).toHaveBeenCalledWith('/monitoring/summary', {});
  });

  it('filters by type from the tabs, and Ongoing by stage', () => {
    render(<MemoryRouter><Monitoring /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /^Complete Papers/ }));
    expect(useFetch).toHaveBeenCalledWith('/monitoring', expect.objectContaining({ submission_type: 'complete_paper' }));

    fireEvent.click(screen.getByRole('button', { name: /^Ongoing/ }));
    const last = useFetch.mock.calls.filter(([url]) => url === '/monitoring').at(-1)[1];
    expect(last.stage).toBe('ongoing');
    expect(last.submission_type).toBeUndefined();
    expect(screen.getByRole('button', { name: /^Ongoing/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('counts each stage in the stage dropdown and shows the record count', () => {
    render(<MemoryRouter><Monitoring /></MemoryRouter>);
    const stage = screen.getByLabelText('Stage');
    expect(within(stage).getByRole('option', { name: 'All Stages (45)' })).toBeInTheDocument();
    expect(within(stage).getByRole('option', { name: 'Draft (19)' })).toBeInTheDocument();
    expect(within(stage).getByRole('option', { name: 'Completed (24)' })).toBeInTheDocument();
    expect(screen.getByText('40 records')).toBeInTheDocument();
  });
});

it('does not offer accomplishment import to the M&E Officer, who monitors only', () => {
  render(<MemoryRouter><Monitoring /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Research Records' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Import Excel' })).not.toBeInTheDocument();
});

it('filters research records by research output for the M&E Officer', () => {
  render(<MemoryRouter><Monitoring /></MemoryRouter>);

  const output = screen.getByLabelText('Research Output');
  expect([...output.options].map(option => option.textContent)).toEqual([
    'All Research Outputs', 'Ongoing', 'Publication', 'Policies', 'Technology Transfer',
    'Funding Opportunities', 'Commercialization', 'Presentation',
  ]);

  fireEvent.change(output, { target: { value: 'publication' } });
  const filter = expect.objectContaining({ track: 'publication' });
  expect(useFetch).toHaveBeenCalledWith('/monitoring', filter);
  expect(useFetch).toHaveBeenCalledWith('/monitoring/summary', filter);
  expect(screen.getByRole('link', { name: 'Export Excel' }).getAttribute('href')).toContain('track=publication');
});

it('shows the presentation title and its original submission in the same row', () => {
  render(<MemoryRouter initialEntries={['/monitoring?track=presentation&search=measuring']}>
    <Monitoring />
  </MemoryRouter>);

  const row = screen.getByText('Measuring the Local Microclimate').closest('tr');
  expect(row).toHaveTextContent('Submission: Microclimate Monitoring');
  expect(screen.getByRole('link', { name: 'Open submission: Microclimate Monitoring' }))
    .toHaveAttribute('href', '/monitoring/projects/39');
});
