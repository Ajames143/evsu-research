import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// Canvas charts cannot render in jsdom; the panel's own logic is what is under test.
vi.mock('react-chartjs-2', () => ({ Line: () => <div data-testid="trend-chart" /> }));

import AnalyticsPanel from './AnalyticsPanel';

const DATA = {
  total: 9,
  kpis: [
    { key: 'total', label: 'Submissions', value: 9 },
    { key: 'approval_rate', label: 'Approval rate', value: 62.5, unit: '%' },
    { key: 'avg_review_days', label: 'Avg. review', value: null, unit: 'days' },
  ],
  byField: {
    stage: [{ value: 'ongoing', count: 6 }, { value: 'completed', count: 3 }],
    campus: [],
  },
  trend: { group: 'quarter', points: [{ period: '2026-Q3', count: 9, sum: 100 }] },
  numeric: { budget: { sum: 1250000, avg: 138888.9, min: 1, max: 2 } },
};

const BREAKDOWNS = [
  { key: 'stage', title: 'By stage', label: v => ({ ongoing: 'Ongoing', completed: 'Completed' })[v] },
  { key: 'campus', title: 'By campus' },
];

describe('AnalyticsPanel', () => {
  it('formats KPIs, including the budget total', () => {
    render(<AnalyticsPanel data={DATA} breakdowns={BREAKDOWNS} budgetField="budget" />);
    expect(screen.getByText('62.5%')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('₱1.25M')).toHaveAttribute('title', '₱1,250,000');
    expect(screen.getByTestId('trend-chart')).toBeInTheDocument();
  });

  it('applies a clicked bar as a filter and marks selected values', () => {
    const onSelect = vi.fn();
    render(<AnalyticsPanel data={DATA} breakdowns={BREAKDOWNS} selected={{ stage: ['completed'] }} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: /Ongoing/ }));
    expect(onSelect).toHaveBeenCalledWith('stage', 'ongoing');
    expect(screen.getByRole('button', { name: /Completed/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches the trend grouping', () => {
    const onGroupChange = vi.fn();
    render(<AnalyticsPanel data={DATA} breakdowns={BREAKDOWNS} onGroupChange={onGroupChange} />);
    expect(screen.getByRole('button', { name: 'Quarter' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Year' }));
    expect(onGroupChange).toHaveBeenCalledWith('year');
  });

  it('has empty, loading and error states', () => {
    const { rerender } = render(<AnalyticsPanel data={DATA} breakdowns={BREAKDOWNS} />);
    expect(screen.getByText('Nothing recorded for this selection.')).toBeInTheDocument();

    rerender(<AnalyticsPanel data={{ ...DATA, total: 0 }} breakdowns={BREAKDOWNS} />);
    expect(screen.getByText(/No records match these filters/)).toBeInTheDocument();

    rerender(<AnalyticsPanel loading data={null} breakdowns={BREAKDOWNS} />);
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();

    rerender(<AnalyticsPanel error="Failed to load data." breakdowns={BREAKDOWNS} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load data.');
  });
});
