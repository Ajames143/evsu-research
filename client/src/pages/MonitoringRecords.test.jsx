import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { MonitoringProject, VerificationEvidence } from './MonitoringRecords.jsx';

const { access, overrides } = vi.hoisted(() => ({ access: { role: 'monitoring_viewer' }, overrides: { value: {} } }));

vi.mock('../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: access }) }));
vi.mock('../hooks/useFetch.js', () => ({ useFetch: () => ({
  data: {
    id: 21, title: 'Digital Transformation in a University', first_name: 'Faculty', last_name: 'Author',
    submission_type: 'complete_paper', status: 'draft', stage: 'draft', quarter: 1, start_date: '2026-03-12',
    submission_readiness: { completed: 3, total: 15 }, review_count: 0,
    history: [{ id: 7, result: 'compliant', findings: 'Evidence reviewed', evaluated_at: '2026-03-16', evaluator: 'Reviewer' }],
    ...overrides.value,
  },
}) }));

function renderProject(path = '/monitoring/projects/21', role = 'monitoring_viewer', project = {}) {
  access.role = role;
  overrides.value = project;
  render(<MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/monitoring/projects/:id" element={<MonitoringProject />} /></Routes>
  </MemoryRouter>);
}

it('shows submission readiness and opens the matching content from the summary or tabs', () => {
  renderProject();
  expect(screen.getByRole('heading', { name: 'Digital Transformation in a University' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '20% Submission readiness' })).toBeInTheDocument();
  expect(within(screen.getByRole('tabpanel', { name: 'Overview' })).getByText('1st Quarter')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '0 Documents' }));
  expect(screen.getByRole('tabpanel', { name: 'Documents' })).toHaveTextContent('No supporting documents were uploaded.');
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Documents' }), { key: 'Home' });
  expect(screen.getByRole('tab', { name: 'Overview', selected: true })).toHaveFocus();

  fireEvent.click(screen.getByRole('button', { name: 'Record evaluation' }));
  expect(within(screen.getByRole('tabpanel', { name: /Evaluations/ })).getByLabelText('Compliance finding')).toBeInTheDocument();
});

it('opens linked evaluation history for admins with read access', () => {
  renderProject('/monitoring/projects/21#evaluation-7', 'admin');
  const panel = screen.getByRole('tabpanel', { name: /Evaluations/ });
  expect(within(panel).getByText('Evidence reviewed')).toBeInTheDocument();
  expect(within(panel).queryByLabelText('Compliance finding')).not.toBeInTheDocument();
});


it('shows the latest evaluation in the summary instead of the hidden review count', () => {
  renderProject();
  fireEvent.click(screen.getByRole('button', { name: 'Compliant Latest of 1 evaluation' }));
  expect(screen.getByRole('tab', { name: /Evaluations/, selected: true })).toBeInTheDocument();
});

it('lets the evaluating officer correct an evaluation while it is still editable', () => {
  const history = [{ id: 7, result: 'compliant', findings: 'Evidence reviewed', evaluated_at: '2026-03-16', evaluator: 'Reviewer', can_edit: true }];
  renderProject('/monitoring/projects/21#evaluation-7', 'monitoring_viewer', { history });
  fireEvent.click(screen.getByRole('button', { name: 'Correct' }));
  expect(screen.getByDisplayValue('Evidence reviewed')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save correction' })).toBeInTheDocument();
});

it('hides Correct once the evaluation is no longer editable', () => {
  renderProject('/monitoring/projects/21#evaluation-7');
  expect(screen.queryByRole('button', { name: 'Correct' })).not.toBeInTheDocument();
});

it('offers a progress-update request for an active proposal only', () => {
  renderProject('/monitoring/projects/21', 'monitoring_viewer', { submission_type: 'proposal', stage: 'ongoing', status: 'ongoing', progress_percent: 40 });
  fireEvent.click(screen.getByRole('button', { name: 'Request update' }));
  expect(screen.getByRole('dialog', { name: 'Request a progress update' })).toBeInTheDocument();
  expect(screen.getByLabelText('Message to the researchers')).toHaveValue('Kindly update the research progress and milestones for this study.');
  cleanup();

  renderProject();
  expect(screen.queryByRole('button', { name: 'Request update' })).not.toBeInTheDocument();
});

it('lays out verification evidence with readable labels', () => {
  access.role = 'admin';
  overrides.value = {
    title: 'EVSU Researcher Develops AI Tool', faculty: 'Aljon Abines', record_date: '2026-01-22',
    verification_status: 'for_verification', type: 'media_coverage', venue_or_outlet: 'Philippine Star (National Daily)',
    description: 'Feature article covering the ClassTrack Pro system.', url: 'https://example.org/story', proposal_id: 21,
  };
  render(<MemoryRouter initialEntries={['/verification/dissemination/5']}>
    <Routes><Route path="/verification/:type/:id" element={<VerificationEvidence />} /></Routes>
  </MemoryRouter>);

  expect(screen.getByRole('heading', { name: 'EVSU Researcher Develops AI Tool' })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Presentation & dissemination');
  expect(screen.getByText('Media coverage')).toBeInTheDocument();
  expect(screen.queryByText('media_coverage')).not.toBeInTheDocument();
  expect(screen.getByText('Philippine Star (National Daily)')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Open external evidence/ })).toHaveAttribute('href', 'https://example.org/story');
  expect(screen.getByRole('link', { name: /Open linked research project/ })).toHaveAttribute('href', '/monitoring/projects/21');
  expect(screen.getByText('No supporting documents were uploaded.')).toBeInTheDocument();
});

it('shows a presented complete paper as Presented at 100%', () => {
  renderProject('/monitoring/projects/21', 'monitoring_viewer', { stage: 'presented', stored_stage: 'draft', progress_percent: 100 });
  expect(screen.getByRole('button', { name: '100% Overall progress' })).toBeInTheDocument();
  expect(screen.getAllByText(/Presented/).length).toBeGreaterThan(0);
  expect(screen.getByText('Presented · 100%')).toBeInTheDocument();
});
