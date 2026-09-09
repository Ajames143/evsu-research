import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import PasswordInput from './PasswordInput';

describe('PasswordInput', () => {
  it('renders as password input by default', () => {
    render(<PasswordInput placeholder="Enter password" />);
    const input = screen.getByPlaceholderText('Enter password');
    expect(input).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Show password')).toBeInTheDocument();
  });

  it('toggles password visibility when eye button is clicked', () => {
    render(<PasswordInput placeholder="Enter password" />);
    const input = screen.getByPlaceholderText('Enter password');
    const toggleBtn = screen.getByLabelText('Show password');

    // Click to show password
    fireEvent.click(toggleBtn);
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Hide password')).toBeInTheDocument();

    // Click again to hide password
    fireEvent.click(screen.getByLabelText('Hide password'));
    expect(input).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Show password')).toBeInTheDocument();
  });

  it('handles value changes and forwards input props', () => {
    const handleChange = vi.fn();
    render(
      <PasswordInput
        value="secret123"
        onChange={handleChange}
        placeholder="Password"
        required
        minLength={8}
      />
    );
    const input = screen.getByPlaceholderText('Password');
    expect(input).toHaveValue('secret123');
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('minlength', '8');

    fireEvent.change(input, { target: { value: 'newpassword' } });
    expect(handleChange).toHaveBeenCalled();
  });
});
