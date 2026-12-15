import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import QuickProposalForm from './QuickProposalForm.jsx';

const { mockQuickCreate, mockUpdateDraftForm } = vi.hoisted(() => ({
  mockQuickCreate: vi.fn().mockResolvedValue({ data: { id: 90 } }),
  mockUpdateDraftForm: vi.fn().mockResolvedValue({ data: { id: 76 } }),
}));

vi.mock('../../contexts/AuthContext.jsx', () => ({ useAuth: () => ({ user: { id: 4, role: 'faculty', first_name: 'Jasten', last_name: 'Treceñe' } }) }));
vi.mock('../../components/ui/Toast.jsx', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({ data: { data: [] } }) }));
vi.mock('../../hooks/useDuplicateCheck.js', () => ({ useDuplicateCheck: () => ({ duplicates: [], checking: false }) }));
vi.mock('../../hooks/useUnsavedChangesWarning.js', () => ({ useUnsavedChangesWarning: () => () => {} }));
vi.mock('../../api/proposalsApi', () => ({ proposalsApi: { quickCreate: mockQuickCreate, updateDraftForm: mockUpdateDraftForm } }));

const sentOf = mock => Object.fromEntries(mock.mock.calls.at(-1).at(-1).entries());

describe('Short Form — Cycle Year', () => {
  it('saves the chosen cycle year with a new draft', async () => {
    render(<MemoryRouter><QuickProposalForm /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Submission type'), { target: { value: 'complete_paper' } });
    fireEvent.change(screen.getByLabelText('Cycle Year'), { target: { value: '2025' } });
    fireEvent.change(screen.getByLabelText('Quarter'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Title/), { target: { value: "Mathy's Quest" } });
    fireEvent.click(screen.getByRole('button', { name: /save as draft/i }));

    await waitFor(() => expect(mockQuickCreate).toHaveBeenCalled());
    expect(sentOf(mockQuickCreate)).toMatchObject({ cycle_year: '2025', quarter: '1', submission_type: 'complete_paper' });
  });

  it('shows a saved draft its cycle year, even one older than the list, and sends it back on save', async () => {
    const draftData = { proposal: { id: 76, title: 'Child Nutrition Monitoring', submission_type: 'complete_paper', cycle_year: 2005, quarter: 1 } };
    render(<MemoryRouter><QuickProposalForm draftData={draftData} /></MemoryRouter>);
    expect(screen.getByLabelText('Cycle Year')).toHaveValue('2005');
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mockUpdateDraftForm).toHaveBeenCalled());
    expect(sentOf(mockUpdateDraftForm)).toMatchObject({ cycle_year: '2005', form_mode: 'summary' });
  });
});
