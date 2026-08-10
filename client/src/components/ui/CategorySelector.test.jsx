import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import CategorySelector from './CategorySelector';
import api from '../../api/axios';

vi.mock('../../api/axios');

describe('CategorySelector', () => {
  it('renders correctly and fetches categories', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        data: {
          categories: [
            { id: 1, name: 'AI & Data Science', icon: 'fa-robot' },
            { id: 2, name: 'Robotics', icon: 'fa-cogs' },
          ]
        }
      }
    });

    render(
      <CategorySelector
        selected={[]}
        onChange={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('AI & Data Science')).toBeInTheDocument();
      expect(screen.getByText('Robotics')).toBeInTheDocument();
    });
  });

  it('selects a category when clicked', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        data: {
          categories: [
            { id: 1, name: 'AI & Data Science', icon: 'fa-robot' },
          ]
        }
      }
    });

    const handleChange = vi.fn();
    render(
      <CategorySelector
        selected={[]}
        onChange={handleChange}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('AI & Data Science')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('AI & Data Science'));
    
    expect(handleChange).toHaveBeenCalledWith([1]);
  });
});
