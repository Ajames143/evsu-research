import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ResearchProgress from '../components/dashboard/ResearchProgressCard.jsx';

describe('Research Progress card', () => {
  it('shows both rates against the proposals presented at the Hearing', () => {
    render(<ResearchProgress progress={{
      presented_at_hearing: 8, completed: 3, completed_percent: 37.5,
      presented_at_conference: 2, conference_percent: 25,
    }} />);

    expect(screen.getByText('proposals presented at the Research Hearing', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '% Completed' })).toHaveAttribute('aria-valuenow', '37.5');
    expect(screen.getByRole('progressbar', { name: '% Presented in Conference' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByText('37.5%')).toBeInTheDocument();
    expect(screen.getByText('3 of 8 have a completed paper')).toBeInTheDocument();
    expect(screen.getByText('2 of 8 were presented at a conference')).toBeInTheDocument();
  });

  it('explains an empty base instead of showing 0%', () => {
    render(<ResearchProgress progress={{
      presented_at_hearing: 0, completed: 0, completed_percent: null,
      presented_at_conference: 0, conference_percent: null,
    }} />);

    expect(screen.getByText(/nothing to measure/)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('renders nothing before the stats arrive', () => {
    const { container } = render(<ResearchProgress progress={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
