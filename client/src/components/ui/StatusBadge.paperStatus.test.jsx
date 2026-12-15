import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import StatusBadge from './StatusBadge.jsx';

const paper = (stage) => render(<StatusBadge kind="stage" status={stage} submissionType="complete_paper" />);

describe('complete paper Status badge', () => {
  it.each([
    ['completed', 'Completed'],
    ['review_completed', 'Under Hearing / Review'],
    ['in_house_review', 'Under Hearing / Review'],
    ['revision', 'Under Hearing / Review'],
    ['rejected', 'Not Approved'],
    ['submitted', 'Submitted'],
    ['presented', 'Presented'],
    ['published', 'Published'],
    ['draft', 'Saved'],
  ])('labels %s as the Status filter does: %s', (stage, label) => {
    paper(stage);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('keeps the stage names for proposals', () => {
    render(<StatusBadge kind="stage" status="research_hearing" submissionType="proposal" />);
    expect(screen.getByText('For Research Hearing')).toBeInTheDocument();
  });
});
