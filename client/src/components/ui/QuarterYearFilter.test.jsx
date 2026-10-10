import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import QuarterYearFilter, {
  ResearchYearDropdown,
  ResearchQuarterDropdown,
  QUARTER_OPTIONS,
  getYearOptions,
} from './QuarterYearFilter.jsx';

describe('QuarterYearFilter component suite', () => {
  describe('ResearchYearDropdown', () => {
    it('renders with default "All Years" selected', () => {
      render(<ResearchYearDropdown value="all" onChange={() => {}} />);
      expect(screen.getByText('All Years')).toBeInTheDocument();
    });

    it('opens popover when clicked and shows year options', () => {
      render(<ResearchYearDropdown value="all" onChange={() => {}} availableYears={[2026, 2025]} />);
      const btn = screen.getByRole('button', { name: /filter by year/i });
      fireEvent.click(btn);

      expect(screen.getByText('Cycle Year')).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /2026/i })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /2025/i })).toBeInTheDocument();
    });

    it('calls onChange with selected year', () => {
      const onChange = vi.fn();
      render(<ResearchYearDropdown value="all" onChange={onChange} availableYears={[2026]} />);
      fireEvent.click(screen.getByRole('button', { name: /filter by year/i }));
      fireEvent.click(screen.getByRole('option', { name: /2026/i }));
      expect(onChange).toHaveBeenCalledWith('2026');
    });

    it('clears filter when clear button is clicked', () => {
      const onChange = vi.fn();
      render(<ResearchYearDropdown value="2026" onChange={onChange} />);
      const clearBtn = screen.getByTitle('Clear year filter');
      fireEvent.click(clearBtn);
      expect(onChange).toHaveBeenCalledWith('all');
    });
  });

  describe('ResearchQuarterDropdown', () => {
    it('renders with default "All Quarters" selected', () => {
      render(<ResearchQuarterDropdown value="all" onChange={() => {}} />);
      expect(screen.getByText('All Quarters')).toBeInTheDocument();
    });

    it('opens popover and lists all 4 quarters', () => {
      render(<ResearchQuarterDropdown value="all" onChange={() => {}} />);
      fireEvent.click(screen.getByRole('button', { name: /filter by quarter/i }));

      expect(screen.getByText('Submission Quarter')).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /1st quarter/i })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /2nd quarter/i })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /3rd quarter/i })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: /4th quarter/i })).toBeInTheDocument();
    });

    it('calls onChange with selected quarter key', () => {
      const onChange = vi.fn();
      render(<ResearchQuarterDropdown value="all" onChange={onChange} />);
      fireEvent.click(screen.getByRole('button', { name: /filter by quarter/i }));
      fireEvent.click(screen.getByRole('option', { name: /1st quarter/i }));
      expect(onChange).toHaveBeenCalledWith('1');
    });

    it('shows short label and clear button when filtered', () => {
      const onChange = vi.fn();
      render(<ResearchQuarterDropdown value="2" onChange={onChange} />);
      expect(screen.getByText('Q2')).toBeInTheDocument();
      const clearBtn = screen.getByTitle('Clear quarter filter');
      fireEvent.click(clearBtn);
      expect(onChange).toHaveBeenCalledWith('all');
    });
  });

  describe('QuarterYearFilter combined', () => {
    it('renders both year and quarter dropdowns', () => {
      render(
        <QuarterYearFilter
          year="2026"
          onYearChange={() => {}}
          quarter="1"
          onQuarterChange={() => {}}
        />
      );
      expect(screen.getByText('Year: 2026')).toBeInTheDocument();
      expect(screen.getByText('Q1')).toBeInTheDocument();
    });
  });
});
