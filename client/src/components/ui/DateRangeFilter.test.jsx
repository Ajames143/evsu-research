import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import DateRangeFilter from './DateRangeFilter';

describe('DateRangeFilter', () => {
  it('renders with label and empty inputs', () => {
    render(
      <DateRangeFilter
        from=""
        to=""
        onFromChange={vi.fn()}
        onToChange={vi.fn()}
        label="Submitted"
      />
    );

    expect(screen.getByText('Submitted')).toBeInTheDocument();
    const fromInput = screen.getByLabelText('Submitted from');
    const toInput = screen.getByLabelText('Submitted to');

    expect(fromInput).toHaveValue('');
    expect(toInput).toHaveValue('');
  });

  it('calls onFromChange and onToChange on input change', () => {
    const handleFrom = vi.fn();
    const handleTo = vi.fn();

    render(
      <DateRangeFilter
        from="2026-01-01"
        to="2026-01-31"
        onFromChange={handleFrom}
        onToChange={handleTo}
        label="Submitted"
      />
    );

    const fromInput = screen.getByLabelText('Submitted from');
    const toInput = screen.getByLabelText('Submitted to');

    expect(fromInput).toHaveValue('2026-01-01');
    expect(toInput).toHaveValue('2026-01-31');

    fireEvent.change(fromInput, { target: { value: '2026-02-01' } });
    expect(handleFrom).toHaveBeenCalledWith('2026-02-01');

    fireEvent.change(toInput, { target: { value: '2026-02-28' } });
    expect(handleTo).toHaveBeenCalledWith('2026-02-28');
  });

  it('renders clear button when range is set and clears values on click', () => {
    const handleFrom = vi.fn();
    const handleTo = vi.fn();

    render(
      <DateRangeFilter
        from="2026-01-01"
        to="2026-01-31"
        onFromChange={handleFrom}
        onToChange={handleTo}
        label="Submitted"
      />
    );

    const clearBtn = screen.getByLabelText('Clear date range');
    expect(clearBtn).toBeInTheDocument();

    fireEvent.click(clearBtn);
    expect(handleFrom).toHaveBeenCalledWith('');
    expect(handleTo).toHaveBeenCalledWith('');
  });

  it('opens presets popover and applies selected preset', () => {
    const handleFrom = vi.fn();
    const handleTo = vi.fn();

    render(
      <DateRangeFilter
        from=""
        to=""
        onFromChange={handleFrom}
        onToChange={handleTo}
        label="Submitted"
      />
    );

    const presetsBtn = screen.getByLabelText('Quick date presets');
    fireEvent.click(presetsBtn);

    expect(screen.getByText('Quick Presets')).toBeInTheDocument();
    const todayOption = screen.getByText('Today');
    expect(todayOption).toBeInTheDocument();

    fireEvent.click(todayOption);
    expect(handleFrom).toHaveBeenCalled();
    expect(handleTo).toHaveBeenCalled();
  });
});
