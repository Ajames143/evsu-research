import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import InHouseReviewPanel from './InHouseReviewPanel';

// Shaped exactly like GET /api/proposals/:id returns it — dates arrive as ISO
// strings, the radio answers as tinyints, and the DOST amounts as decimal
// strings from mysql2.
const paper = {
  submission_type: 'complete_paper',
  start_date: '2026-01-04T16:00:00.000Z',
  end_date: '2026-07-31T16:00:00.000Z',
  is_ongoing_study: 0,
  is_published_study: 1,
  type_of_research: 'Applied Research',
  socioeconomic_objective: 'Education',
  research_cluster: 'Education, Humanities and the Arts',
  urdea_agenda: 'Quality Education',
  urdea_target: '4.1 By 2030, ensure that all girls and boys complete free, equitable and quality primary and secondary education',
  urdea_indicator: '4.1.1 Proportion of children achieving at least a minimum proficiency level',
};

const presenter = {
  id: 10, name: 'Albasin, Ira Gem',
  qualification: 'Doctoral Level or Equivalent',
  specialization: 'Engineering and Technology',
  age: 41, sex: 'Female', time_spent_percent: 50,
  source_of_funding: 'institution',
  funding_amount_institution: '15000.00',
  funding_amount_other_gov: null, funding_amount_private: null,
  funding_amount_foreign: null, funding_amount_other_sources: null,
};

const coAuthor = {
  id: 11, name: 'Cruz, Juan D.',
  qualification: 'Master Level or Equivalent',
  specialization: 'Social Sciences',
  age: 35, sex: 'Male', time_spent_percent: 20,
  source_of_funding: null,
};

describe('InHouseReviewPanel', () => {
  it('renders nothing for a proposal — that track answers via form_options', () => {
    const { container } = render(
      <InHouseReviewPanel proposal={{ ...paper, submission_type: 'proposal' }} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the study status, classification and URDEA drill-down', () => {
    render(<InHouseReviewPanel proposal={paper} />);

    expect(screen.getByText('Applied Research')).toBeInTheDocument();
    expect(screen.getByText('Education, Humanities and the Arts')).toBeInTheDocument();
    expect(screen.getByText('Quality Education')).toBeInTheDocument();
    expect(screen.getByText(paper.urdea_target)).toBeInTheDocument();
    expect(screen.getByText(paper.urdea_indicator)).toBeInTheDocument();

    // is_ongoing_study 0 / is_published_study 1 read back as No / Yes.
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.getByText('Yes')).toBeInTheDocument();
  });

  it('labels each person and resolves the funding amount for their chosen source', () => {
    render(
      <InHouseReviewPanel
        proposal={paper}
        presenterEntries={[presenter]}
        coAuthorEntries={[coAuthor]}
      />
    );

    expect(screen.getByText('Presenter #1: Albasin, Ira Gem')).toBeInTheDocument();
    expect(screen.getByText('Co-Author 1: Cruz, Juan D.')).toBeInTheDocument();
    expect(screen.getByText("Institution's Own Funds · ₱15,000")).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('renders an unanswered question as a dash rather than blank', () => {
    render(<InHouseReviewPanel proposal={{
      submission_type: 'complete_paper',
      start_date: null, end_date: null,
      is_ongoing_study: null, is_published_study: null,
    }} />);

    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    // Nothing was classified, so that card is absent entirely.
    expect(screen.queryByText('Classification')).not.toBeInTheDocument();
  });
});
