import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ResearchTrackDropdown, { TRACK_OPTIONS } from './ResearchTrackDropdown';

describe('ResearchTrackDropdown', () => {
  it('renders with default "Future Plans" selected', () => {
    render(<ResearchTrackDropdown value="all" onChange={vi.fn()} />);
    expect(screen.getByText('Future Plans')).toBeInTheDocument();
  });

  it('renders count badge when counts are provided', () => {
    const counts = { all: 6, ongoing: 2, tech_transfer: 1 };
    render(<ResearchTrackDropdown value="all" counts={counts} onChange={vi.fn()} />);
    expect(screen.getByText('6')).toBeInTheDocument();
  });

  it('opens popover when clicked and shows all pathway options', () => {
    render(<ResearchTrackDropdown value="all" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: /future plans/i });
    fireEvent.click(trigger);

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByText('Technology Transferred')).toBeInTheDocument();
    expect(screen.getByText('Ongoing')).toBeInTheDocument();
    expect(screen.getByText('Policies')).toBeInTheDocument();
    expect(screen.getByText('Commercialized')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
  });

  it('calls onChange with selected key when an option is clicked', () => {
    const handleChange = vi.fn();
    render(<ResearchTrackDropdown value="all" onChange={handleChange} />);
    const trigger = screen.getByRole('button', { name: /future plans/i });
    fireEvent.click(trigger);

    const techTransferOption = screen.getByRole('option', { name: /technology transferred/i });
    fireEvent.click(techTransferOption);

    expect(handleChange).toHaveBeenCalledWith('tech_transfer');
  });

  it('clears filter back to "all" when clear button is clicked on active filter', () => {
    const handleChange = vi.fn();
    render(<ResearchTrackDropdown value="tech_transfer" onChange={handleChange} />);
    expect(screen.getByText('Technology Transferred')).toBeInTheDocument();

    const clearBtn = screen.getByTitle('Clear pathway filter');
    fireEvent.click(clearBtn);

    expect(handleChange).toHaveBeenCalledWith('all');
  });
});
