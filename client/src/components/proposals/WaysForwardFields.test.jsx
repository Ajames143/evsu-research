import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WaysForwardFields from './WaysForwardFields.jsx';
import WaysForwardPanel from './WaysForwardPanel.jsx';

describe('Ways Forward', () => {
  it('lets a researcher select a policy pathway without implying a completed output', () => {
    const onSelectedChange = vi.fn();
    render(
      <WaysForwardFields
        selected={[]}
        details=""
        onSelectedChange={onSelectedChange}
        onDetailsChange={() => {}}
      />
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /policy development/i }));
    expect(onSelectedChange).toHaveBeenCalledWith(['policy_utilization']);
    expect(screen.getByText(/plans only and do not create completed output records/i)).toBeInTheDocument();
  });

  it('renders saved pathways and narrative on the proposal detail view', () => {
    render(<WaysForwardPanel proposal={{
      future_plan_pathways: JSON.stringify(['publication', 'policy_utilization']),
      future_plans: 'Prepare a policy brief after journal submission.',
    }} />);

    expect(screen.getByText('Publication')).toBeInTheDocument();
    expect(screen.getByText('Policy Development / Utilization')).toBeInTheDocument();
    expect(screen.getByText('Prepare a policy brief after journal submission.')).toBeInTheDocument();
  });
});
