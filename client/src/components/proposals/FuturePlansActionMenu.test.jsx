import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../ui/Toast.jsx';
import FuturePlansActionMenu from './FuturePlansActionMenu.jsx';

// Mock useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock proposalsApi
const { mockUpdateFlags } = vi.hoisted(() => ({
  mockUpdateFlags: vi.fn().mockResolvedValue({ data: { message: 'Flags updated' } }),
}));

vi.mock('../../api/proposalsApi.js', () => ({
  proposalsApi: {
    updateFlags: mockUpdateFlags,
  },
}));

describe('FuturePlansActionMenu Component', () => {
  const sampleProposal = {
    id: 55,
    title: 'Smart Aquaponics Monitoring Using Edge Computing',
    reference_code: 'RP-2026-055',
    is_published_study: 0,
    has_publication: 0,
    tech_transfer_potential: 1,
    has_tech_transfer: 1,
    commercialization_potential: 0,
    has_commercialization: 0,
    has_policy: 0,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the Future Plans action button', () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    const btn = screen.getByRole('button', { name: /future plans/i });
    expect(btn).toBeInTheDocument();
  });

  it('opens dropdown and displays all 5 downstream pathways', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    const btn = screen.getByRole('button', { name: /future plans/i });
    fireEvent.click(btn);

    expect(screen.getByText('Post-Research Pathways')).toBeInTheDocument();
    expect(screen.getByText('Publish Study')).toBeInTheDocument();
    expect(screen.getByText('Technology Transfer')).toBeInTheDocument();
    expect(screen.getByText('Commercialize Output')).toBeInTheDocument();
    expect(screen.getByText('Policy Brief / Utilization')).toBeInTheDocument();
    expect(screen.getByText('Conference Presentation')).toBeInTheDocument();
    expect(screen.getByText(/manage pathway hub/i)).toBeInTheDocument();
  });

  it('navigates to publications route with prefilled proposal query params on click', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /future plans/i }));
    fireEvent.click(screen.getByText('Publish Study'));

    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringContaining('/publications?new=1&proposal_id=55')
    );
  });

  it('navigates to tech-transfer route with prefilled proposal on click', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /future plans/i }));
    fireEvent.click(screen.getByText('Technology Transfer'));

    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringContaining('/tech-transfer?new=1&proposal_id=55')
    );
  });

  it('opens modal and saves updated pathway flags', async () => {
    const onUpdated = vi.fn();
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} onUpdated={onUpdated} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /future plans/i }));
    fireEvent.click(screen.getByText(/manage pathway hub/i));

    // Modal opens
    expect(screen.getByText('Post-Research Pathways & Future Plans')).toBeInTheDocument();
    expect(screen.getByText('Smart Aquaponics Monitoring Using Edge Computing')).toBeInTheDocument();

    // Check "Published Study" checkbox
    const publishedCheckbox = screen.getByLabelText(/published study/i);
    expect(publishedCheckbox).not.toBeChecked();
    fireEvent.click(publishedCheckbox);
    expect(publishedCheckbox).toBeChecked();

    // Submit form
    const saveBtn = screen.getByRole('button', { name: /save pathway tags/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockUpdateFlags).toHaveBeenCalledWith(55, {
        is_published_study: 1,
        tech_transfer_potential: 1,
        commercialization_potential: 0,
      });
      expect(onUpdated).toHaveBeenCalled();
    });
  });
});
