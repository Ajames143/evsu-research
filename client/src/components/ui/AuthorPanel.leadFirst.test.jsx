import { render, screen, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import AuthorPanel from './AuthorPanel.jsx';

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({ user: { id: 4, role: 'faculty', instructor_id: 54, first_name: 'Jasten', last_name: 'Treceñe' } }),
}));
vi.mock('./Toast.jsx', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../hooks/useFetch.js', () => ({ useFetch: () => ({ data: { data: [] } }) }));
vi.mock('../../api/authorsApi', () => ({
  authorsApi: {
    forProposal: vi.fn().mockResolvedValue({ data: { data: { authors: [
      { id: 1, name: 'Jasten Kenneth Treceñe', author_role: 'lead', instructor_id: 54, is_external: 0, email: 'jastenkenneth.trecene@evsu.edu.ph' },
      { id: 2, name: 'Dianne Para-ase', author_role: 'co', instructor_id: null, is_external: 1, email: null, affiliation: null },
      { id: 3, name: 'Ritchie M. Atar', author_role: 'co', instructor_id: null, is_external: 1, email: null, affiliation: 'EVSU-Carigara' },
    ] } } }),
    reorder: vi.fn(),
  },
}));

const rowOf = name => screen.getByText(name).closest('.author-panel__item');

describe('AuthorPanel — the lead is always author 1', () => {
  it('gives the lead no move buttons and lets no co-author move above it', async () => {
    render(<AuthorPanel proposalId={76} />);
    await screen.findByText('Dianne Para-ase');

    const lead = rowOf('Jasten Kenneth Treceñe');
    for (const button of within(lead).getAllByTitle(/^Move/)) {
      expect(button).toBeDisabled();
    }
    const firstCo = rowOf('Dianne Para-ase');
    expect(within(firstCo).getByRole('button', { name: /move up/i })).toBeDisabled();
    expect(within(firstCo).getByRole('button', { name: /move down/i })).toBeEnabled();
    expect(within(rowOf('Ritchie M. Atar')).getByRole('button', { name: /move up/i })).toBeEnabled();
  });

  it('says so when a co-author has no email or affiliation, instead of a bare dash', async () => {
    render(<AuthorPanel proposalId={76} />);
    await screen.findByText('Dianne Para-ase');
    expect(within(rowOf('Dianne Para-ase')).getByText('No email or affiliation recorded')).toBeInTheDocument();
    expect(within(rowOf('Ritchie M. Atar')).getByText('EVSU-Carigara')).toBeInTheDocument();
  });
});
