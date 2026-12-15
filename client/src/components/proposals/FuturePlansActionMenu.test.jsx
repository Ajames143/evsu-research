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

const {
  mockUpdateFlags, mockPolicyUtilizations, mockPublicationsList, mockPublicationsCreate,
  mockCreatePolicyUtilization, mockTechTransferFind, mockTechTransferCreate,
  mockCommercializationList, mockCommercializationCreate, mockDisseminationList, mockDisseminationCreate,
  mockDisseminationUploadDocuments,
} = vi.hoisted(() => ({
  mockUpdateFlags: vi.fn().mockResolvedValue({ data: { message: 'Flags updated' } }),
  mockPolicyUtilizations: vi.fn().mockResolvedValue({ data: { records: [{ id: 84, title: 'Policy Output', stage: 'adopted' }] } }),
  mockPublicationsList: vi.fn().mockResolvedValue({ data: { data: [{ id: 77, title: 'Published Study', publication_status: 'published' }] } }),
  mockPublicationsCreate: vi.fn().mockResolvedValue({ data: { id: 91, title: 'Smart Aquaponics Monitoring Using Edge Computing' } }),
  mockCreatePolicyUtilization: vi.fn().mockResolvedValue({ data: { id: 94 } }),
  mockTechTransferFind: vi.fn().mockResolvedValue({ data: { id: 81, title: 'Technology Transfer Output', stage: 'transferred' } }),
  mockTechTransferCreate: vi.fn().mockResolvedValue({ data: { id: 92 } }),
  mockCommercializationList: vi.fn().mockResolvedValue({ data: { data: [{ id: 82, product_name: 'Commercial Output', stage: 'market_launch' }] } }),
  mockCommercializationCreate: vi.fn().mockResolvedValue({ data: { id: 93 } }),
  mockDisseminationList: vi.fn().mockResolvedValue({ data: { data: [{ id: 83, title: 'Conference Output', conference_status: 'presented' }] } }),
  mockDisseminationCreate: vi.fn().mockResolvedValue({ data: { id: 95 } }),
  mockDisseminationUploadDocuments: vi.fn().mockResolvedValue({ data: { documents: [] } }),
}));

vi.mock('../../api/proposalsApi.js', () => ({
  proposalsApi: {
    updateFlags: mockUpdateFlags,
    policyUtilizations: mockPolicyUtilizations,
    createPolicyUtilization: mockCreatePolicyUtilization,
  },
}));

vi.mock('../../api/publicationsApi.js', () => ({
  publicationsApi: { list: mockPublicationsList, create: mockPublicationsCreate },
}));
vi.mock('../../api/techTransferApi.js', () => ({
  techTransferApi: { find: mockTechTransferFind, create: mockTechTransferCreate },
}));
vi.mock('../../api/commercializationApi.js', () => ({
  commercializationApi: { list: mockCommercializationList, create: mockCommercializationCreate },
}));
vi.mock('../../api/disseminationApi.js', () => ({
  disseminationApi: {
    list: mockDisseminationList,
    create: mockDisseminationCreate,
    uploadDocuments: mockDisseminationUploadDocuments,
  },
}));

describe('FuturePlansActionMenu Component', () => {
  const sampleProposal = {
    id: 55,
    instructor_id: 38,
    title: 'Smart Aquaponics Monitoring Using Edge Computing',
    reference_code: 'RP-2026-055',
    stage: 'completed',
    status: 'completed',
    progress_percent: 100,
    is_published_study: 0,
    has_publication: 0,
    tech_transfer_potential: 1,
    has_tech_transfer: 1,
    commercialization_potential: 0,
    has_commercialization: 0,
    has_policy: 0,
    funding_eligible: 0,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not expose Research Output before the paper is completed', () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={{ ...sampleProposal, stage: 'submitted', status: 'submitted', progress_percent: 20 }} />
        </MemoryRouter>
      </ToastProvider>
    );

    expect(screen.queryByRole('button', { name: /research output/i })).not.toBeInTheDocument();
  });

  it('offers only presentation and publication on a saved complete paper', () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={{
            ...sampleProposal, submission_type: 'complete_paper', stage: 'draft', status: 'draft',
            progress_percent: 0, has_tech_transfer: 0, tech_transfer_potential: 0,
          }} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    expect(screen.getByText('Publish Study')).toBeInTheDocument();
    expect(screen.getByText('Conference Presentation')).toBeInTheDocument();
    expect(screen.queryByText('Technology Transfer')).not.toBeInTheDocument();
    expect(screen.queryByText('Funding Eligibility Declaration')).not.toBeInTheDocument();
    expect(screen.queryByText('Commercialize Output')).not.toBeInTheDocument();
    expect(screen.queryByText('Policy Brief / Utilization')).not.toBeInTheDocument();
  });

  it('renders the Research Output action button', () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    const btn = screen.getByRole('button', { name: /research output/i });
    expect(btn).toBeInTheDocument();
  });

  it('opens dropdown and displays every research output pathway', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    const btn = screen.getByRole('button', { name: /research output/i });
    fireEvent.click(btn);

    expect(screen.getByText('Post-Research Pathways')).toBeInTheDocument();
    expect(screen.getByText('Publish Study')).toBeInTheDocument();
    expect(screen.getByText('Technology Transfer')).toBeInTheDocument();
    expect(screen.getByText('Funding Eligibility Declaration')).toBeInTheDocument();
    expect(screen.getByText('Commercialize Output')).toBeInTheDocument();
    expect(screen.getByText('Policy Brief / Utilization')).toBeInTheDocument();
    expect(screen.getByText('Conference Presentation')).toBeInTheDocument();
    expect(screen.queryByText(/manage pathway hub/i)).not.toBeInTheDocument();
  });

  it('opens the publication form for an unpublished completed study instead of redirecting', () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /publish study/i }));

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText('Add Publication')).toBeInTheDocument();
    expect(screen.getByLabelText(/publication title/i)).toHaveValue(sampleProposal.title);
    expect(screen.getByRole('button', { name: /save publication/i })).toBeInTheDocument();
  });

  it('creates and links a published record from the completed paper modal', async () => {
    const onUpdated = vi.fn();
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} onUpdated={onUpdated} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /publish study/i }));
    fireEvent.change(screen.getByLabelText(/date published/i), { target: { value: '2026-09-30' } });
    fireEvent.change(screen.getByLabelText(/journal name/i), { target: { value: 'EVSU Research Journal' } });
    fireEvent.click(screen.getByRole('button', { name: /save publication/i }));

    await waitFor(() => {
      expect(mockPublicationsCreate).toHaveBeenCalledWith(expect.objectContaining({
        proposal_id: 55,
        instructor_id: 38,
        title: sampleProposal.title,
        publication_type: 'journal_article',
        publication_status: 'published',
        publication_date: '2026-09-30',
        index_type: ['non_indexed'],
        journal_name: 'EVSU Research Journal',
      }));
      expect(onUpdated).toHaveBeenCalled();
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('ticks several indexes, but Non-indexed only on its own', async () => {
    mockPublicationsCreate.mockClear();
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );
    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /publish study/i }));
    const box = name => screen.getByRole('checkbox', { name });
    expect(box('Non-indexed')).toBeChecked();
    fireEvent.click(box('Scopus'));
    fireEvent.click(box('Web of Science'));
    expect(box('Scopus')).toBeChecked();
    expect(box('Web of Science')).toBeChecked();
    expect(box('Non-indexed')).not.toBeChecked();
    fireEvent.click(box('Non-indexed'));
    expect(box('Non-indexed')).toBeChecked();
    expect(box('Scopus')).not.toBeChecked();
    expect(box('Web of Science')).not.toBeChecked();
    fireEvent.click(box('Scopus'));
    fireEvent.click(box('ASEAN Citation Index'));
    fireEvent.change(screen.getByLabelText(/date published/i), { target: { value: '2026-09-30' } });
    fireEvent.click(screen.getByRole('button', { name: /save publication/i }));
    await waitFor(() => expect(mockPublicationsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ index_type: ['scopus', 'aci'] })));
  });

  it('shows linked publication information without leaving Completed Papers', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu
            proposal={{ ...sampleProposal, has_publication: 1, publication_id: 77 }}
          />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^publish study.*published/i }));
    expect(mockNavigate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    const viewInformation = screen.getByRole('menuitem', { name: /view publish study information for smart aquaponics/i });
    fireEvent.click(viewInformation);

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(await screen.findByText('Publication Details')).toBeInTheDocument();
    expect(screen.getByText('Published Study')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit record/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /request certificate/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /request certificate/i }));
    expect(screen.getByText('Request Published Certificate')).toBeInTheDocument();
  });

  it.each([
    ['Technology Transfer', 'Save Technology Transfer'],
    ['Funding Eligibility Declaration', 'Confirm Self-Declaration'],
    ['Commercialize Output', 'Save Commercialization Record'],
    ['Policy Brief / Utilization', 'Save Policy Utilization'],
    ['Conference Presentation', 'Save Presentation'],
  ])('opens an inline form for unrecorded %s without redirecting', (label, saveLabel) => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(label, 'i') }));

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText(label === 'Funding Eligibility Declaration' ? 'Self-Declare Funding Eligibility' : `Add ${label}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: saveLabel })).toBeInTheDocument();
  });

  it.each([
    ['Technology Transfer', 'Save Technology Transfer', mockTechTransferCreate],
    ['Funding Eligibility Declaration', 'Confirm Self-Declaration', mockUpdateFlags],
    ['Commercialize Output', 'Save Commercialization Record', mockCommercializationCreate],
    ['Policy Brief / Utilization', 'Save Policy Utilization', mockCreatePolicyUtilization],
    ['Conference Presentation', 'Save Presentation', mockDisseminationCreate],
  ])('creates and links %s from its inline form', async (label, saveLabel, apiMock) => {
    const onUpdated = vi.fn();
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu
            proposal={{ ...sampleProposal, tech_transfer_potential: 0, has_tech_transfer: 0 }}
            onUpdated={onUpdated}
          />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(label, 'i') }));
    fireEvent.click(screen.getByRole('button', { name: saveLabel }));

    await waitFor(() => {
      expect(apiMock).toHaveBeenCalled();
      expect(onUpdated).toHaveBeenCalled();
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('uploads a faculty presentation certificate from the inline presentation form', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /conference presentation/i }));
    const certificate = new File(['%PDF-1.4 certificate'], 'presentation-certificate.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/certificate of presentation/i), {
      target: { files: [certificate] },
    });
    fireEvent.click(screen.getByRole('button', { name: /save presentation/i }));

    await waitFor(() => expect(mockDisseminationUploadDocuments).toHaveBeenCalledTimes(1));
    const [recordId, formData] = mockDisseminationUploadDocuments.mock.calls[0];
    expect(recordId).toBe(95);
    expect(formData.get('certificate')).toBe(certificate);
  });

  it.each([
    ['Technology Transfer', { tech_transfer_id: 81 }, 'Technology Transfer Details'],
    ['Funding Eligibility Declaration', { funding_eligible: 1 }, 'Funding Eligibility Declaration'],
    ['Commercialize Output', { commercialization_id: 82 }, 'Commercialization Details'],
    ['Policy Brief / Utilization', { has_policy: 1 }, 'Policy Utilization Details'],
    ['Conference Presentation', { has_presentation: 1, presentation_id: 83 }, 'Presentation Details'],
  ])('shows the linked %s information without changing pages', async (label, outputFields, detailTitle) => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={{ ...sampleProposal, ...outputFields }} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(`view ${label} information`, 'i') }));

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: detailTitle })).toBeInTheDocument();
    expect(screen.getByText('Authors & Contributors')).toBeInTheDocument();
    expect(screen.getByText('Files & External Links')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit record/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /request certificate/i })).not.toBeInTheDocument();
  });

  it('opens the linked output in inline edit mode', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={{ ...sampleProposal, tech_transfer_id: 81 }} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /view technology transfer information/i }));
    expect(await screen.findByText('Technology Transfer Details')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /edit record/i }));

    expect(screen.getByText('Edit Technology Transfer')).toBeInTheDocument();
    expect(screen.getByLabelText(/technology.*output title/i)).toHaveValue('Technology Transfer Output');
  });

  it('keeps the dropdown inside a narrow viewport', () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 300 });

    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={sampleProposal} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    const menu = screen.getByRole('menu', { name: /post-research pathways/i });
    expect(menu).toHaveStyle({ left: '12px', width: '276px' });

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
  });

  it('opens an existing output directly instead of the pathway hub', async () => {
    render(
      <ToastProvider>
        <MemoryRouter>
          <FuturePlansActionMenu proposal={{ ...sampleProposal, publication_id: 77, has_publication: 1 }} />
        </MemoryRouter>
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /research output/i }));
    fireEvent.click(screen.getByText('Publish Study'));

    await waitFor(() => {
      expect(screen.getByText('Publication Details')).toBeInTheDocument();
    });
    expect(screen.queryByText('Research Output Pathways')).not.toBeInTheDocument();
  });
});
