import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Link } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Reports from './Reports.jsx';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../api/axios', () => ({ default: { get } }));
vi.mock('../hooks/useOrgUnits.js', () => ({ useOrgUnits: () => ({ campusNames: [] }) }));
vi.mock('react-chartjs-2', () => ({ Bar: () => null, Line: () => null, Doughnut: () => null }));

it('keeps the current report totals when a previous filter responds late', async () => {
  let finishOld;
  let oldSignal;
  get.mockImplementation((url, { params, signal } = {}) => {
    if (url !== '/reports/stats') return Promise.resolve({ data: [] });
    if (params.year === '2024') {
      oldSignal = signal;
      return new Promise(resolve => { finishOld = resolve; });
    }
    return Promise.resolve({ data: { proposals: { total: 37 } } });
  });

  render(
    <MemoryRouter initialEntries={['/reports?year=2024']}>
      <Link to="/reports?year=2025">Switch report year</Link>
      <Reports />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('link', { name: 'Switch report year' }));
  const total = screen.getByText('Total Proposals').closest('.summary-card');
  expect(await screen.findByText('37')).toBeInTheDocument();
  expect(oldSignal.aborted).toBe(true);

  await act(async () => finishOld({ data: { proposals: { total: 81 } } }));
  expect(total).toHaveTextContent('37');
  expect(total).not.toHaveTextContent('81');
});
