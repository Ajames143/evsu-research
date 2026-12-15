import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import MissingDetailsPanel from './MissingDetailsPanel.jsx';

it('opens a short list and folds a long one to its count', () => {
  const { rerender } = render(<MissingDetailsPanel items={['Select the cluster.']} />);
  expect(screen.getByText('1 detail still needed before you can submit')).toBeInTheDocument();
  expect(screen.getByText('Select the cluster.')).toBeInTheDocument();

  const many = ['A.', 'B.', 'C.', 'D.', 'E.', 'F.'];
  rerender(<MissingDetailsPanel items={many} />);
  expect(screen.getByText('6 details still needed before you can submit')).toBeInTheDocument();
  expect(screen.queryByText('A.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Show list/ }));
  expect(screen.getByText('F.')).toBeInTheDocument();
});

it('shows nothing once every detail is filled in', () => {
  const { container } = render(<MissingDetailsPanel items={[]} />);
  expect(container).toBeEmptyDOMElement();
});
