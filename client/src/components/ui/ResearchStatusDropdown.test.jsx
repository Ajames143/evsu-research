import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ResearchStatusDropdown from './ResearchStatusDropdown';

describe('ResearchStatusDropdown', () => {
  it('renders with default "All Statuses" selected', () => {
    render(<ResearchStatusDropdown value="all" onChange={vi.fn()} />);
    expect(screen.getByText('All Statuses')).toBeInTheDocument();
  });

  it('renders count badge when counts are provided', () => {
    const counts = { all: 6, draft: 1, submitted: 0, ongoing: 2 };
    render(<ResearchStatusDropdown value="all" counts={counts} onChange={vi.fn()} />);
    expect(screen.getByText('6')).toBeInTheDocument();
  });

  it('opens popover when clicked and shows all status options', () => {
    render(<ResearchStatusDropdown value="all" onChange={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: /all statuses/i });
    fireEvent.click(trigger);

    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
    expect(screen.getByText('Under Hearing / Review')).toBeInTheDocument();
    expect(screen.getByText('Ongoing')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Not Approved')).toBeInTheDocument();
  });

  it('calls onChange with selected key when an option is clicked', () => {
    const handleChange = vi.fn();
    render(<ResearchStatusDropdown value="all" onChange={handleChange} />);
    const trigger = screen.getByRole('button', { name: /all statuses/i });
    fireEvent.click(trigger);

    const ongoingOption = screen.getByRole('option', { name: /ongoing/i });
    fireEvent.click(ongoingOption);

    expect(handleChange).toHaveBeenCalledWith('ongoing');
  });

  it('clears filter back to "all" when clear button is clicked on active filter', () => {
    const handleChange = vi.fn();
    render(<ResearchStatusDropdown value="ongoing" onChange={handleChange} />);
    expect(screen.getByText('Ongoing')).toBeInTheDocument();

    const clearBtn = screen.getByTitle('Clear status filter');
    fireEvent.click(clearBtn);

    expect(handleChange).toHaveBeenCalledWith('all');
  });
});
