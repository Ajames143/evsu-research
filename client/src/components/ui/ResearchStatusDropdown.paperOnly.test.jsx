import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ResearchStatusDropdown from './ResearchStatusDropdown.jsx';

const openOptions = () => fireEvent.click(screen.getByRole('button', { name: /All Statuses/ }));
const optionLabels = () => screen.getAllByRole('option').map(option => option.textContent.trim());

describe('complete paper status options', () => {
  it('offers accepted papers only Completed, Presented, Published and both', () => {
    render(<ResearchStatusDropdown value="all" onChange={() => {}} showPaperStatuses paperStatusesOnly />);
    openOptions();
    expect(optionLabels()).toEqual(['All Statuses', 'Completed', 'Presented', 'Published', 'Presented & Published']);
  });

  it('offers papers for In-House Review Saved, the review steps and Not Accepted', () => {
    render(<ResearchStatusDropdown value="all" onChange={() => {}} paperReviewOnly />);
    openOptions();
    expect(optionLabels()).toEqual(['All Statuses', 'Saved', 'Submitted', 'Under Hearing / Review', 'Not Accepted']);
  });

  it('offers a list of every paper all of them, never Ongoing', () => {
    render(<ResearchStatusDropdown value="all" onChange={() => {}} paperStatusesOnly paperReviewOnly />);
    openOptions();
    expect(optionLabels()).toEqual([
      'All Statuses', 'Saved', 'Submitted', 'Under Hearing / Review', 'Not Accepted',
      'Completed', 'Presented', 'Published', 'Presented & Published',
    ]);
  });
});
