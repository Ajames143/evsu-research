import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import PanelSummary from './PanelSummary.jsx';

const panel = {
  assigned_count: 2, submitted_count: 0, min_reviewers: 0, quorum_met: true, panel_score: null,
  reviewers: [
    { assignment_id: 1, reviewer_name: 'James Pedrera', status: 'pending' },
    { assignment_id: 2, reviewer_name: 'Jeffrey Negros', status: 'declined' },
  ],
};

describe('PanelSummary seat labels', () => {
  it('never says "your" on a list of other panel members', () => {
    render(<PanelSummary panel={panel} />);
    expect(screen.queryByText(/your review/i)).toBeNull();
    expect(screen.getByText('Review pending')).toBeInTheDocument();
    expect(screen.getByText('Declined')).toBeInTheDocument();
  });

  it('with scoring off, shows a seated member as a panel member, not awaiting a review', () => {
    render(<PanelSummary panel={panel} showScores={false} />);
    expect(screen.getByText('Panel member')).toBeInTheDocument();
    expect(screen.queryByText(/pending|awaiting/i)).toBeNull();
    expect(screen.getByText('Declined')).toBeInTheDocument();
  });
});
