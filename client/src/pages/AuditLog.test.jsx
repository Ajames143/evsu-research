import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import AuditLog from './AuditLog.jsx';

vi.mock('../hooks/useFetch.js', () => ({
  useFetch: () => ({
    data: {
      data: [
        {
          id: 1,
          action: 'update',
          entity: 'proposal',
          created_at: '2026-01-01T00:00:00Z',
          old_values: '{"status":"draft"}',
          new_values: { status: 'submitted' },
        },
        {
          id: 2,
          action: 'create',
          entity: 'user',
          created_at: '2026-01-01T00:00:00Z',
          new_values: { name: 'Maria' },
        },
      ],
    },
  }),
}));

it('expands changed values in a full-width row below the selected audit entry', () => {
  render(<AuditLog />);

  const [firstToggle, secondToggle] = screen.getAllByRole('button', { name: 'Show changed values' });
  fireEvent.click(firstToggle);

  const detailRow = firstToggle.closest('tr').nextElementSibling;
  expect(firstToggle).toHaveAttribute('aria-expanded', 'true');
  expect(firstToggle).toHaveAttribute('aria-controls', detailRow.id);
  expect(detailRow.cells[0].colSpan).toBe(screen.getAllByRole('columnheader').length);
  expect(within(detailRow).getByText('draft')).toBeVisible();
  expect(within(detailRow).getByText('submitted')).toBeVisible();

  fireEvent.click(secondToggle);
  expect(firstToggle).toHaveAttribute('aria-expanded', 'false');
  expect(detailRow).not.toBeInTheDocument();
  expect(within(secondToggle.closest('tr').nextElementSibling).getByText('Maria')).toBeVisible();

  fireEvent.click(secondToggle);
  expect(secondToggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('heading', { name: 'Before' })).not.toBeInTheDocument();
});
