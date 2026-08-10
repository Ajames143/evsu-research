import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import StatusBadge from './StatusBadge';

describe('StatusBadge', () => {
  it('renders correctly with approved status', () => {
    const { container } = render(<StatusBadge status="approved" />);
    const badge = screen.getByText('Approved');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveStyle('color: var(--color-success)');
  });

  it('renders correctly with rejected status', () => {
    render(<StatusBadge status="rejected" />);
    const badge = screen.getByText('Rejected');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveStyle('color: var(--color-danger)');
  });

  it('renders correctly with under_review status', () => {
    render(<StatusBadge status="under_review" />);
    const badge = screen.getByText('Under Review');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveStyle('color: var(--color-accent)');
  });

  it('formats unknown status gracefully', () => {
    render(<StatusBadge status="unknown_state" />);
    const badge = screen.getByText('unknown_state');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveStyle('color: var(--text-muted)');
  });
});
