import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ResearchSummaryPanel from './ResearchSummaryPanel.jsx';

it('shows the saved Short Form and identifies each blank field', () => {
  render(
    <MemoryRouter>
      <ResearchSummaryPanel
        proposal={{
          submission_type: 'complete_paper', cycle_year: 2025, quarter: 3, title: 'Coastal monitoring study',
          start_date: '2026-08-01', venue: 'EVSU Main Campus', host: '  ',
        }}
        authors={[{ author_role: 'lead', name: 'Alex Santos' }]}
        documents={[{ doc_type: 'complete_paper', file_name: 'study.pdf' }]}
        editTo="/research/42/edit"
      />
    </MemoryRouter>,
  );

  const summary = within(screen.getByRole('region', { name: 'Short Form' }));
  expect(summary.getByText('Complete Paper (In-House Review)')).toBeInTheDocument();
  expect(summary.getByText('Coastal monitoring study')).toBeInTheDocument();
  expect(summary.getByText('2025')).toBeInTheDocument();
  expect(summary.getByText('Alex Santos')).toBeInTheDocument();
  expect(summary.getByText('EVSU Main Campus')).toBeInTheDocument();
  expect(summary.getByText('study.pdf')).toBeInTheDocument();
  expect(summary.getByText(/Co-Author\(s\), End Date, Host/)).toBeInTheDocument();
  expect(summary.getAllByText('Not filled in')).toHaveLength(3);
  expect(summary.getByRole('link', { name: 'Complete submission form' })).toHaveAttribute('href', '/research/42/edit');
});
