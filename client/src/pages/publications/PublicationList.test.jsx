import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../../components/ui/Toast.jsx';
import PublicationList from './PublicationList.jsx';

// Mock contexts
vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: { id: 30, instructor_id: 38, role: 'faculty', first_name: 'Greg', last_name: 'Campos' }
  })
}));

// Mock APIs
const { mockPublications } = vi.hoisted(() => ({
  mockPublications: [
    {
      id: 101,
      title: 'Precision Microclimate Sensing for Highland Vegetable Farms',
      publication_type: 'journal_article',
      journal_name: 'Philippine Journal of Science',
      volume_no: '152',
      issue_no: '4',
      publisher: null,
      isbn: null,
      index_type: 'scopus',
      publication_date: '2026-08-15',
      publication_year: 2026,
      publication_status: 'published',
      utilization: 'technology_transfer',
      file_path: 'uploads/publications/paper_101.pdf',
      file_name: 'microclimate_sensing.pdf',
      file_size: 1024 * 500,
      url: 'https://doi.org/10.1016/j.scienta.2026.101',
      instructor_id: 38,
      first_name: 'Greg',
      last_name: 'Campos',
      department: 'Computer Science',
      proposal_title: 'AI-Powered Microclimate Monitoring',
      co_author_names: 'Aljon Abines',
      co_author_ids: '99',
      co_authors: 'Maria Santos (UP Tacloban)',
      verified: 1
    },
    {
      id: 102,
      title: 'Advanced Agri-Tech Innovations in Post-Harvest Storage',
      publication_type: 'book',
      journal_name: null,
      volume_no: null,
      issue_no: null,
      publisher: 'Academic Press Eastern Visayas',
      isbn: '978-0-12-824350-1',
      index_type: 'ched_recognized',
      publication_date: '2026-05-10',
      publication_year: 2026,
      publication_status: 'published',
      utilization: 'commercialization',
      file_path: null,
      file_name: null,
      file_size: null,
      url: null,
      instructor_id: 38,
      first_name: 'Greg',
      last_name: 'Campos',
      department: 'Computer Science',
      proposal_title: null,
      co_author_names: null,
      co_author_ids: null,
      co_authors: null,
      verified: 0
    }
  ]
}));

vi.mock('../../api/publicationsApi', () => ({
  publicationsApi: {
    list: vi.fn().mockResolvedValue({
      data: {
        data: mockPublications,
        meta: { page: 1, per_page: 20, total: 2, last_page: 1 }
      }
    }),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    uploadDocument: vi.fn(),
    removeDocument: vi.fn()
  }
}));

vi.mock('../../api/proposalsApi', () => ({
  proposalsApi: {
    list: vi.fn().mockResolvedValue({ data: { data: [] } }),
    linkPublication: vi.fn()
  }
}));

vi.mock('../../api/facultyApi', () => ({
  facultyApi: {
    list: vi.fn().mockResolvedValue({ data: { data: [] } })
  }
}));

describe('PublicationList Refactored Table', () => {
  it('renders the 8 essential table headers and excludes bloated redundant columns', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <PublicationList />
        </MemoryRouter>
      </ToastProvider>
    );

    // Wait for data to load
    await waitFor(() => {
      expect(screen.getByText('Precision Microclimate Sensing for Highland Vegetable Farms')).toBeInTheDocument();
    });

    // Check that the 8 essential headers are present:
    const expectedHeaders = [
      '#',
      'Publication',
      'Venue / Publisher',
      'Author(s)',
      'Indexing',
      'Date Published',
      'Verification',
      'Actions'
    ];

    expectedHeaders.forEach(header => {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    });

    // Verify bloated redundant columns are NOT separate table headers
    const removedHeaders = [
      'Volume No.',
      'Issue No.',
      'ISBN',
      'Co-Author(s) — Faculty',
      'Other Co-Author(s) from another School',
      'PDF File',
      'URL'
    ];

    removedHeaders.forEach(removed => {
      expect(screen.queryByRole('columnheader', { name: removed })).not.toBeInTheDocument();
    });
  });

  it('renders publication information, venue, and authors cleanly in the table row', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <PublicationList />
        </MemoryRouter>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Precision Microclimate Sensing for Highland Vegetable Farms')).toBeInTheDocument();
    });

    // Venue should combine journal name and Vol/Issue cleanly
    expect(screen.getByText('Philippine Journal of Science')).toBeInTheDocument();
    expect(screen.getByText('Vol. 152, Issue 4')).toBeInTheDocument();

    // Book row should show publisher and ISBN cleanly
    expect(screen.getByText('Academic Press Eastern Visayas')).toBeInTheDocument();
    expect(screen.getByText('ISBN: 978-0-12-824350-1')).toBeInTheDocument();

    // Inline access links should be present for row 1
    expect(screen.getByTitle(/Download PDF: microclimate_sensing.pdf/i)).toBeInTheDocument();
    expect(screen.getByTitle(/Open URL \/ DOI/i)).toBeInTheDocument();

    // Authors should show lead author and co-author summary
    expect(screen.getAllByText('Greg Campos').length).toBeGreaterThan(0);
    expect(screen.getByText('Aljon Abines, Maria Santos')).toBeInTheDocument();
    expect(screen.getByText('Sole Author')).toBeInTheDocument();
  });

  it('opens View Details modal with full bibliographic data when clicking publication title', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <PublicationList />
        </MemoryRouter>
      </ToastProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Precision Microclimate Sensing for Highland Vegetable Farms')).toBeInTheDocument();
    });

    // Click the publication title to open the modal
    const titleButton = screen.getByRole('button', { name: /Precision Microclimate Sensing for Highland Vegetable Farms/i });
    fireEvent.click(titleButton);

    // Modal should now be open
    expect(screen.getByText('Publication Details')).toBeInTheDocument();
    expect(screen.getByText('Authors & Contributors')).toBeInTheDocument();
    expect(screen.getByText('Files & External Links')).toBeInTheDocument();

    // Check details inside modal
    expect(screen.getByText('Originated from research:')).toBeInTheDocument();
    expect(screen.getAllByText('AI-Powered Microclimate Monitoring').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Aljon Abines')).toBeInTheDocument();
    expect(screen.getByText('Maria Santos')).toBeInTheDocument();
    expect(screen.getByText('UP Tacloban')).toBeInTheDocument();
  });
});
