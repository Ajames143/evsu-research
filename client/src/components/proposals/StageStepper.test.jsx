import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import StageStepper from './StageStepper.jsx';

const STEPS = ['Draft - not Submitted', 'Submitted', 'Ongoing', 'Proposal Hearing', 'Revision', 'Accepted', 'Ongoing Study'];
const current = container => container.querySelector('[aria-current="step"]')?.textContent;

describe('StageStepper for a proposal', () => {
  it('shows the seven proposal steps', () => {
    render(<StageStepper submissionType="proposal" stage="draft" />);
    for (const step of STEPS) expect(screen.getByText(step)).toBeInTheDocument();
    expect(screen.queryByText('Approved – For Implementation')).toBeNull();
  });

  it.each([
    ['draft', 'Draft - not Submitted'],
    ['submitted', 'Submitted'],
    ['presented_draft', 'Ongoing'],
    ['research_hearing', 'Proposal Hearing'],
    ['review_completed', 'Proposal Hearing'],
    ['deferred', 'Proposal Hearing'],
    ['revision', 'Revision'],
  ])('puts %s on its step', (stage, text) => {
    const { container } = render(<StageStepper submissionType="proposal" stage={stage} />);
    expect(current(container)).toBe(text);
  });

  it('stops on Accepted once approved, with Ongoing Study still ahead', () => {
    const { container } = render(<StageStepper submissionType="proposal" stage="approved" />);
    expect(current(container)).toBe('Accepted');
    expect(container.querySelectorAll('.fa-check')).toHaveLength(6);
  });

  it('moves on to Ongoing Study once the researcher marks it ongoing', () => {
    const { container } = render(<StageStepper submissionType="proposal" stage="ongoing" />);
    expect(current(container)).toBe('Ongoing Study');
    expect(container.querySelectorAll('.fa-check')).toHaveLength(7);
  });

  it('keeps the Not Approved callout for a rejected proposal', () => {
    render(<StageStepper submissionType="proposal" stage="rejected" />);
    expect(screen.queryByText('Proposal Hearing')).toBeNull();
  });

  it('leaves a complete paper on its own track', () => {
    render(<StageStepper submissionType="complete_paper" stage="submitted" />);
    expect(screen.queryByText('Proposal Hearing')).toBeNull();
    expect(screen.queryByText('Draft - not Submitted')).toBeNull();
  });
});

describe('StageStepper: Ongoing', () => {
  it('ticks Draft and Submitted for a presented draft and stops on Ongoing', () => {
    const { container } = render(<StageStepper submissionType="proposal" stage="presented_draft" />);
    expect(container.querySelector('[aria-current="step"]')?.textContent).toBe('Ongoing');
    // Draft and Submitted are done; the current step is checked too.
    expect(container.querySelectorAll('.fa-check')).toHaveLength(3);
  });
});

describe('StageStepper for a complete paper', () => {
  it('names the first step Saved', () => {
    render(<StageStepper submissionType="complete_paper" stage="in_house_review" />);
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.queryByText('Draft')).toBeNull();
  });
});

describe('StageStepper for a complete paper: last step', () => {
  it('names the last step Completed', () => {
    render(<StageStepper submissionType="complete_paper" stage="completed" />);
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.queryByText('Accepted as Completed Research')).toBeNull();
  });

  it('fills the current complete-paper step like the saved one', () => {
    const { container } = render(<StageStepper submissionType="complete_paper" stage="submitted" />);
    const current = screen.getByText('Submitted').parentElement.firstElementChild;
    expect(current.querySelector('.fa-check')).not.toBeNull();
    expect(current).not.toHaveTextContent('2');
    expect(container.querySelectorAll('.fa-check')).toHaveLength(2);
  });
});
