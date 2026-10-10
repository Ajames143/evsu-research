import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import MilestoneSuggestionPicker from './MilestoneSuggestionPicker';

describe('MilestoneSuggestionPicker', () => {
  it('renders input box with placeholder and toggle button', () => {
    render(<MilestoneSuggestionPicker value="" onChange={vi.fn()} />);
    expect(screen.getByPlaceholderText(/e\.g\. Hardware sensor deployment completed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /toggle suggestions dropdown/i })).toBeInTheDocument();
  });

  it('opens dropdown when input or toggle button is clicked and shows suggestion choices without emojis or icons', () => {
    render(<MilestoneSuggestionPicker value="" onChange={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: /toggle suggestions dropdown/i });
    fireEvent.click(toggle);

    expect(screen.getByPlaceholderText(/Search suggestions/i)).toBeInTheDocument();
    expect(screen.getByText('Literature Review & Theoretical Framework Finalized')).toBeInTheDocument();
    expect(screen.getByText('Hardware Sensor & Equipment Deployment Completed')).toBeInTheDocument();
    expect(screen.getByText('Other (Please specify)')).toBeInTheDocument();
  });

  it('allows multiple selections and updates the milestone value', () => {
    const handleChange = vi.fn();
    render(<MilestoneSuggestionPicker value="" onChange={handleChange} />);

    // Open dropdown
    const toggle = screen.getByRole('button', { name: /toggle suggestions dropdown/i });
    fireEvent.click(toggle);

    // Select first item
    const litReview = screen.getByText('Literature Review & Theoretical Framework Finalized');
    fireEvent.click(litReview);
    expect(handleChange).toHaveBeenCalledWith('Literature Review & Theoretical Framework Finalized');

    // Select second item
    const hardware = screen.getByText('Hardware Sensor & Equipment Deployment Completed');
    fireEvent.click(hardware);
    expect(handleChange).toHaveBeenCalledWith(
      'Literature Review & Theoretical Framework Finalized; Hardware Sensor & Equipment Deployment Completed'
    );
  });

  it('reveals "Please specify other milestone" input when Other is selected and includes custom text', () => {
    const handleChange = vi.fn();
    render(<MilestoneSuggestionPicker value="" onChange={handleChange} />);

    // Open dropdown
    const toggle = screen.getByRole('button', { name: /toggle suggestions dropdown/i });
    fireEvent.click(toggle);

    // Select "Other (Please specify)"
    const otherOption = screen.getByText('Other (Please specify)');
    fireEvent.click(otherOption);

    // "Please specify other milestone:" input should appear
    const otherInput = screen.getByPlaceholderText(/Type custom milestone details/i);
    expect(otherInput).toBeInTheDocument();

    // Type custom text
    fireEvent.change(otherInput, { target: { value: 'Stakeholder validation meeting conducted' } });
    expect(handleChange).toHaveBeenCalledWith('Stakeholder validation meeting conducted');
  });

  it('allows removing selections via chip remove button', () => {
    const handleChange = vi.fn();
    render(<MilestoneSuggestionPicker value="" onChange={handleChange} />);

    // Open and select an item
    const toggle = screen.getByRole('button', { name: /toggle suggestions dropdown/i });
    fireEvent.click(toggle);
    const litReview = screen.getByText('Literature Review & Theoretical Framework Finalized');
    fireEvent.click(litReview);

    // Chip should exist with remove button
    const removeBtn = screen.getByTitle(/Remove Literature Review/i);
    expect(removeBtn).toBeInTheDocument();

    fireEvent.click(removeBtn);
    expect(handleChange).toHaveBeenCalledWith('');
  });

  it('allows user to directly type custom text into the input', () => {
    const handleChange = vi.fn();
    render(<MilestoneSuggestionPicker value="" onChange={handleChange} />);

    const input = screen.getByPlaceholderText(/e\.g\. Hardware sensor deployment completed/i);
    fireEvent.change(input, { target: { value: 'Direct manual milestone text' } });
    expect(handleChange).toHaveBeenCalledWith('Direct manual milestone text');
  });
});
