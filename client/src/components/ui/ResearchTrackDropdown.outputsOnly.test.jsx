import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ResearchTrackDropdown from './ResearchTrackDropdown.jsx';

describe('Research Output pathways', () => {
  it('lists only research outputs', () => {
    render(<ResearchTrackDropdown value="all" onChange={() => {}} withCompletePaper outputsOnly />);
    fireEvent.click(screen.getByRole('button', { name: /All Pathways/ }));
    for (const label of ['Complete Paper', 'Publication', 'Policies', 'Technology Transfer', 'Commercialization', 'Presentation']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText('Ongoing')).not.toBeInTheDocument();
    expect(screen.queryByText('Funding Opportunities')).not.toBeInTheDocument();
  });

  it('keeps every pathway elsewhere', () => {
    render(<ResearchTrackDropdown value="all" onChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /All Pathways/ }));
    expect(screen.getByText('Ongoing')).toBeInTheDocument();
    expect(screen.getByText('Funding Opportunities')).toBeInTheDocument();
  });
});
