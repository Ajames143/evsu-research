import { useState, useRef, useEffect, useCallback } from 'react';
import { useToast } from '../ui/Toast.jsx';
import Modal from '../ui/Modal.jsx';
import RequestCertificateModal from '../certificates/RequestCertificateModal.jsx';
import { proposalsApi } from '../../api/proposalsApi.js';
import { publicationsApi } from '../../api/publicationsApi.js';
import { techTransferApi } from '../../api/techTransferApi.js';
import { commercializationApi } from '../../api/commercializationApi.js';
import { disseminationApi } from '../../api/disseminationApi.js';
import { formatDate } from '../../utils/helpers.js';
import {
  COMMERCIALIZATION_STAGES,
  CONFERENCE_STATUSES,
  IP_STATUSES,
  IP_TYPES,
  isPaperInReview,
  PARTNER_TYPES,
  PRESENTATION_TYPES,
  PUBLICATION_INDEX_TYPES,
  parseIndexTypes,
  toggleIndexType,
  PUBLICATION_TYPES,
  TECH_TRANSFER_STAGES,
  TRANSFER_MODES,
} from '../../utils/constants.js';

/**
 * Research Output pathways available from Complete Papers.
 */
const PATHWAYS = [
  {
    key: 'publication',
    label: 'Publish Study',
    saveLabel: 'Save Publication',
    sublabel: 'Submit journal article, book chapter, or indexed paper',
    icon: 'fa-book-open',
    color: '#059669',
    bg: 'rgba(16, 185, 129, 0.1)',
    border: 'rgba(16, 185, 129, 0.25)',
    route: (p) => `/publications?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    viewRoute: (p) => p.publication_id ? `/publications?view=${p.publication_id}` : null,
    hasRecord: (p) => Boolean(p.has_publication && p.publication_id),
    badgeText: 'Published',
  },
  {
    key: 'tech_transfer',
    label: 'Technology Transfer',
    saveLabel: 'Save Technology Transfer',
    sublabel: 'Document IP filing, patent, licensing & tech adoption',
    icon: 'fa-lightbulb',
    color: '#7c3aed',
    bg: 'rgba(139, 92, 246, 0.1)',
    border: 'rgba(139, 92, 246, 0.25)',
    route: (p) => `/tech-transfer?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    viewRoute: (p) => p.tech_transfer_id ? `/tech-transfer?proposal_id=${p.id}` : null,
    hasRecord: (p) => Boolean(p.has_tech_transfer && p.tech_transfer_id),
    badgeText: 'Transferred',
  },
  {
    key: 'funding',
    label: 'Funding Eligibility Declaration',
    createTitle: 'Self-Declare Funding Eligibility',
    saveLabel: 'Confirm Self-Declaration',
    sublabel: 'Self-declare this completed research as eligible for external funding',
    icon: 'fa-hand-holding-dollar',
    color: '#0f766e',
    bg: 'rgba(15, 118, 110, 0.1)',
    border: 'rgba(15, 118, 110, 0.25)',
    route: (p) => `/research/${p.id}`,
    viewRoute: (p) => p.funding_eligible ? `/research/${p.id}` : null,
    hasRecord: (p) => Boolean(p.funding_eligible),
    badgeText: 'Self-Declared Eligible',
    registerable: false,
  },
  {
    key: 'commercialization',
    label: 'Commercialize Output',
    saveLabel: 'Save Commercialization Record',
    sublabel: 'Register product launch, spinoff, or market sales',
    icon: 'fa-store',
    color: '#d97706',
    bg: 'rgba(245, 158, 11, 0.1)',
    border: 'rgba(245, 158, 11, 0.25)',
    route: (p) => `/commercialization?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    viewRoute: (p) => p.commercialization_id ? `/commercialization?proposal_id=${p.id}` : null,
    hasRecord: (p) => Boolean(p.has_commercialization && p.commercialization_id),
    badgeText: 'Commercialized',
  },
  {
    key: 'policy',
    label: 'Policy Brief / Utilization',
    saveLabel: 'Save Policy Utilization',
    sublabel: 'Record policy adoption by LGU, agency, or institution',
    icon: 'fa-gavel',
    color: '#2563eb',
    bg: 'rgba(59, 130, 246, 0.1)',
    border: 'rgba(59, 130, 246, 0.25)',
    route: (p) => `/research/${p.id}?action=add-policy-utilization`,
    viewRoute: (p) => p.has_policy ? `/research/${p.id}#policy-utilization` : null,
    hasRecord: (p) => Boolean(p.has_policy),
    badgeText: 'Policy Utilized',
  },
  {
    key: 'presentation',
    label: 'Conference Presentation',
    saveLabel: 'Save Presentation',
    sublabel: 'Log presentation, acceptance letter, and certificate',
    icon: 'fa-microphone',
    color: '#4f46e5',
    bg: 'rgba(79, 70, 229, 0.1)',
    border: 'rgba(79, 70, 229, 0.25)',
    route: (p) => `/presentations?new=1&proposal_id=${p.id}&title=${encodeURIComponent(p.title || '')}`,
    viewRoute: (p) => p.presentation_id ? `/presentations?proposal_id=${p.id}` : null,
    hasRecord: (p) => Boolean(p.has_presentation),
    badgeText: 'Presented',
  },
];

const DETAIL_FIELDS = {
  publication: [
    ['publication_type', 'Publication Type'], ['publication_status', 'Publication Status'],
    ['journal_name', 'Journal'], ['publisher', 'Publisher'], ['publication_date', 'Date Published'],
    ['url', 'External Link'],
  ],
  tech_transfer: [
    ['stage', 'Stage'], ['status', 'Status'], ['ip_status', 'IP Status'], ['ip_type', 'IP Type'],
    ['partner_name', 'Partner'], ['transfer_mode', 'Transfer Mode'], ['agreement_date', 'Agreement Date'],
    ['remarks', 'Remarks'],
  ],
  commercialization: [
    ['stage', 'Stage'], ['readiness_level', 'Readiness Level'], ['market', 'Target Market'],
    ['partner_name', 'Partner'], ['launch_date', 'Launch Date'], ['revenue_to_date', 'Revenue to Date'],
    ['units_sold', 'Units Sold'], ['remarks', 'Remarks'],
  ],
  policy: [
    ['stage', 'Stage'], ['stakeholder', 'Stakeholder'], ['stage_date', 'Date Reached'],
    ['policy_title', 'Policy Register'], ['verification_status', 'Verification'], ['description', 'Evidence / Notes'],
  ],
  presentation: [
    ['presentation_type', 'Presentation Type'], ['conference_status', 'Conference Status'],
    ['venue_or_outlet', 'Venue'], ['organizer', 'Organizer'], ['event_date', 'Event Date'],
    ['url', 'External Link'], ['description', 'Description'],
  ],
  funding: [['status', 'Status'], ['description', 'Information']],
};

const humanize = (value) => String(value).replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
const displayValue = (key, value) => {
  if (!value && value !== 0) return '—';
  if (key.includes('date')) return formatDate(value);
  return key === 'url' ? value : humanize(value);
};

const DETAIL_TITLES = {
  publication: 'Publication Details',
  tech_transfer: 'Technology Transfer Details',
  funding: 'Funding Eligibility Declaration',
  commercialization: 'Commercialization Details',
  policy: 'Policy Utilization Details',
  presentation: 'Presentation Details',
};

const outputStatus = (pathway, record) => {
  if (pathway.key === 'publication') return record.publication_status || 'published';
  if (pathway.key === 'presentation') return record.conference_status || 'presented';
  if (pathway.key === 'funding') return 'funding_eligible';
  return record.stage || record.status || pathway.badgeText;
};

const canRequestOutputCertificate = (pathway, record) => (
  (pathway.key === 'publication' && (!record.publication_status || record.publication_status === 'published')) ||
  (pathway.key === 'tech_transfer' && ['filed', 'granted'].includes(record.ip_status))
);

const successfulOutputStatuses = new Set([
  'published', 'presented', 'transferred', 'adopted', 'implemented', 'market_launch',
  'commercialized', 'funding_eligible', 'filed', 'granted', 'verified', 'approved',
]);

const outputStatusStyle = (status) => successfulOutputStatuses.has(String(status).toLowerCase())
  ? { background: 'var(--color-success-light)', color: 'var(--color-success)' }
  : { background: 'var(--bg-card-hover, #f1f5f9)', color: 'var(--text-secondary)' };

const outputAuthorName = (proposal, record) => {
  if (record.author_name) return record.author_name;
  const recordName = [record.first_name, record.last_name].filter(Boolean).join(' ');
  if (recordName) return recordName;
  const proposalName = [proposal.first_name, proposal.last_name].filter(Boolean).join(' ');
  return proposalName || proposal.presenter_name || proposal.proponent || 'Research Faculty';
};

const newPublicationForm = (proposal) => ({
  title: proposal?.title || '',
  publication_type: 'journal_article',
  publication_date: '',
  index_types: ['non_indexed'],
  journal_name: '',
  volume_no: '',
  issue_no: '',
  publisher: '',
  isbn: '',
  conference_name: '',
  conference_date: '',
  conference_location: '',
  url: '',
});

const POLICY_STAGES = {
  potential: 'Potential',
  recommendation_prepared: 'Recommendation Prepared',
  submitted_to_stakeholder: 'Submitted to Stakeholder',
  adopted: 'Adopted',
  implemented: 'Implemented',
};

const newOutputForm = (key, proposal) => {
  const title = proposal?.title || '';
  if (key === 'tech_transfer') return {
    title, description: '', stage: 'for_assessment', status: 'active',
    ip_status: 'none', ip_type: '', transfer_mode: '', partner_name: '', partner_type: '', remarks: '',
  };
  if (key === 'commercialization') return {
    product_name: title, description: '', stage: 'under_assessment', readiness_level: '',
    market: '', partner_name: '', partner_type: '', launch_date: '', revenue_to_date: '', units_sold: '', remarks: '',
  };
  if (key === 'policy') return {
    title, stage: 'potential', stakeholder: '', stage_date: '', policy_id: '', description: '',
  };
  if (key === 'presentation') return {
    title, presentation_type: 'regional', conference_status: 'presented',
    venue_or_outlet: '', organizer: '', event_date: '', url: '', description: '',
  };
  return { status: 'eligible' };
};

/**
 * Research whose outputs may be recorded: completed research, or a complete
 * paper already presented or published. The server shows such a paper as
 * Presented/Published at 100% even while its stored stage is still draft.
 */
export function isFinishedResearch(proposal) {
  if (!proposal) return false;
  if (proposal.stage === 'completed' || proposal.status === 'completed' || Number(proposal.progress_percent) >= 100) return true;
  // A paper still under hearing or review waits for ORME's decision first.
  if (isPaperInReview(proposal)) return false;
  return proposal.submission_type === 'complete_paper' && ['presented', 'published'].includes(proposal.display_stage);
}

/**
 * A complete paper saved as a draft and not yet accepted by ORME. Its author
 * may record where it was presented or published before ORME accepts it.
 */
export function isSavedPaper(proposal) {
  return proposal?.submission_type === 'complete_paper' && proposal.stage === 'draft';
}

/** The pathways open to a saved paper: the two that show it is finished. */
const SAVED_PAPER_PATHWAYS = ['presentation', 'publication'];

export default function FuturePlansActionMenu({
  proposal,
  onUpdated,
  canCreateOutput = true,
}) {
  const isCompleted = isFinishedResearch(proposal);
  // A saved paper with no presentation or publication yet: only those two.
  const savedOnly = !isCompleted && isSavedPaper(proposal);

  // Downstream outputs belong to completed research. A draft/submitted paper
  // must finish the Complete Paper workflow before these actions are exposed;
  // a presented or published paper has finished it (see isFinishedResearch).
  let toast;
  try {
    toast = useToast();
  } catch {
    toast = { success: () => {}, error: () => {} };
  }
  const [open, setOpen] = useState(false);
  const [publicationModalOpen, setPublicationModalOpen] = useState(false);
  const [publicationEditing, setPublicationEditing] = useState(null);
  const [publicationForm, setPublicationForm] = useState(() => newPublicationForm(proposal));
  const [publicationSaving, setPublicationSaving] = useState(false);
  const [publicationError, setPublicationError] = useState('');
  const [createPathway, setCreatePathway] = useState(null);
  const [editingOutput, setEditingOutput] = useState(null);
  const [outputForm, setOutputForm] = useState({});
  const [presentationCertificate, setPresentationCertificate] = useState(null);
  const [outputSaving, setOutputSaving] = useState(false);
  const [outputError, setOutputError] = useState('');
  const [outputDetail, setOutputDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [certificateRequest, setCertificateRequest] = useState(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 310 });
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const positionMenu = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const gutter = 12;
    const width = Math.min(310, Math.max(0, window.innerWidth - (gutter * 2)));
    const availableHeight = Math.max(0, window.innerHeight - (gutter * 2));
    const expectedHeight = Math.min(450, availableHeight);
    const spaceBelow = window.innerHeight - rect.bottom - gutter;
    const spaceAbove = rect.top - gutter;
    const openAbove = spaceBelow < expectedHeight && spaceAbove > spaceBelow;
    const desiredTop = openAbove ? rect.top - expectedHeight - 6 : rect.bottom + 6;

    setMenuPos({
      top: Math.min(Math.max(gutter, desiredTop), Math.max(gutter, window.innerHeight - expectedHeight - gutter)),
      left: Math.min(
        Math.max(gutter, rect.right - width),
        Math.max(gutter, window.innerWidth - width - gutter),
      ),
      width,
    });
  }, []);

  // Position menu intelligently relative to trigger button
  const toggleMenu = (e) => {
    e.stopPropagation();
    if (!open) positionMenu();
    setOpen(prev => !prev);
  };

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e) => {
      if (
        menuRef.current && !menuRef.current.contains(e.target) &&
        buttonRef.current && !buttonRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', positionMenu);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', positionMenu);
    };
  }, [open, positionMenu]);

  const handleNavigate = (pathway) => {
    setOpen(false);
    if (pathway?.viewRoute?.(proposal)) {
      handleViewOutput(pathway);
      return;
    }
    if (
      pathway?.key === 'publication' &&
      !proposal.publication_id &&
      canCreateOutput
    ) {
      setPublicationForm(newPublicationForm(proposal));
      setPublicationEditing(null);
      setPublicationError('');
      setPublicationModalOpen(true);
      return;
    }
    if (!pathway?.viewRoute?.(proposal) && canCreateOutput) {
      setCreatePathway(pathway);
      setEditingOutput(null);
      setOutputForm(newOutputForm(pathway.key, proposal));
      setPresentationCertificate(null);
      setOutputError('');
      return;
    }
  };

  const handlePublicationChange = (field) => (event) => {
    setPublicationForm(current => ({ ...current, [field]: event.target.value }));
  };

  const handleCreatePublication = async (event) => {
    event.preventDefault();
    const title = publicationForm.title.trim();
    if (!title || !publicationForm.publication_date || !publicationForm.index_types.length) {
      setPublicationError('Please complete all required publication fields.');
      return;
    }

    setPublicationSaving(true);
    setPublicationError('');
    try {
      const isJournal = publicationForm.publication_type === 'journal_article';
      const isBook = publicationForm.publication_type === 'book';
      const isProceedings = publicationForm.publication_type === 'conference_proceedings';
      const usesPublisher = publicationForm.publication_type === 'book_chapter' || isBook || isProceedings;
      const payload = {
        proposal_id: Number(proposal.id),
        instructor_id: Number(proposal.instructor_id),
        title,
        publication_type: publicationForm.publication_type,
        publication_status: 'published',
        publication_date: publicationForm.publication_date,
        index_type: publicationForm.index_types,
        utilization: 'none',
        journal_name: isJournal ? publicationForm.journal_name.trim() || null : null,
        volume_no: isJournal ? publicationForm.volume_no.trim() || null : null,
        issue_no: isJournal ? publicationForm.issue_no.trim() || null : null,
        publisher: usesPublisher ? publicationForm.publisher.trim() || null : null,
        isbn: isBook ? publicationForm.isbn.trim() || null : null,
        conference_name: isProceedings ? publicationForm.conference_name.trim() || null : null,
        conference_date: isProceedings ? publicationForm.conference_date || null : null,
        conference_location: isProceedings ? publicationForm.conference_location.trim() || null : null,
        url: publicationForm.url.trim() || null,
      };
      if (publicationEditing?.id) await publicationsApi.update(publicationEditing.id, payload);
      else await publicationsApi.create(payload);
      toast.success(publicationEditing ? 'Publication updated successfully.' : 'Publication recorded and linked to this completed research.');
      setPublicationModalOpen(false);
      setPublicationEditing(null);
      await onUpdated?.();
    } catch (err) {
      setPublicationError(err.response?.data?.error || 'Failed to record the publication.');
    } finally {
      setPublicationSaving(false);
    }
  };

  const handleOutputChange = (field) => (event) => {
    setOutputForm(current => ({ ...current, [field]: event.target.value }));
  };

  const handleCreateOutput = async (event) => {
    event.preventDefault();
    if (!createPathway) return;

    const key = createPathway.key;
    const requiredTitle = key === 'commercialization' ? outputForm.product_name : outputForm.title;
    if (key !== 'funding' && !String(requiredTitle || '').trim()) {
      setOutputError(key === 'commercialization' ? 'Product name is required.' : 'Title is required.');
      return;
    }

    setOutputSaving(true);
    setOutputError('');
    try {
      if (key === 'tech_transfer') {
        const payload = {
          ...outputForm,
          proposal_id: Number(proposal.id),
          instructor_id: Number(proposal.instructor_id),
          title: outputForm.title.trim(),
        };
        if (editingOutput?.id) await techTransferApi.update(editingOutput.id, payload);
        else await techTransferApi.create(payload);
      } else if (key === 'commercialization') {
        const payload = {
          ...outputForm,
          proposal_id: Number(proposal.id),
          instructor_id: Number(proposal.instructor_id),
          product_name: outputForm.product_name.trim(),
        };
        if (editingOutput?.id) await commercializationApi.update(editingOutput.id, payload);
        else await commercializationApi.create(payload);
      } else if (key === 'policy') {
        const payload = {
          ...outputForm,
          title: outputForm.title.trim(),
        };
        if (editingOutput?.id) await proposalsApi.updatePolicyUtilization(editingOutput.id, payload);
        else await proposalsApi.createPolicyUtilization(proposal.id, payload);
      } else if (key === 'presentation') {
        const payload = {
          ...outputForm,
          proposal_id: Number(proposal.id),
          instructor_id: Number(proposal.instructor_id),
          title: outputForm.title.trim(),
          type: 'conference_presentation',
        };
        let recordId = editingOutput?.id;
        if (recordId) {
          await disseminationApi.update(recordId, payload);
        } else {
          const response = await disseminationApi.create(payload);
          recordId = response.data.id;
          // If the subsequent file upload fails, a retry updates this newly
          // created record instead of creating a duplicate presentation.
          setEditingOutput({ ...payload, id: recordId, documents: [] });
        }
        if (presentationCertificate) {
          const documents = new FormData();
          documents.append('certificate', presentationCertificate);
          await disseminationApi.uploadDocuments(recordId, documents);
        }
      } else if (key === 'funding') {
        await proposalsApi.updateFlags(proposal.id, { funding_eligible: 1 });
      }

      toast.success(editingOutput
        ? `${createPathway.label} updated successfully.`
        : `${createPathway.label} recorded and linked to this ${savedOnly ? 'paper' : 'completed research'}.`);
      setCreatePathway(null);
      setEditingOutput(null);
      await onUpdated?.();
    } catch (err) {
      setOutputError(err.response?.data?.error || `Failed to record ${createPathway.label.toLowerCase()}.`);
    } finally {
      setOutputSaving(false);
    }
  };

  const handleEditOutput = (pathway, record) => {
    setOutputDetail(null);
    if (pathway.key === 'publication') {
      setPublicationForm({
        ...newPublicationForm(proposal),
        ...record,
        publication_date: record.publication_date ? String(record.publication_date).slice(0, 10) : '',
        index_types: parseIndexTypes(record.index_type).length ? parseIndexTypes(record.index_type) : ['non_indexed'],
        journal_name: record.journal_name || '', volume_no: record.volume_no || '', issue_no: record.issue_no || '',
        publisher: record.publisher || '', isbn: record.isbn || '', url: record.url || '',
        conference_name: record.conference_name || '',
        conference_date: record.conference_date ? String(record.conference_date).slice(0, 10) : '',
        conference_location: record.conference_location || '',
      });
      setPublicationEditing(record);
      setPublicationError('');
      setPublicationModalOpen(true);
      return;
    }

    const form = { ...newOutputForm(pathway.key, proposal), ...record };
    for (const dateKey of ['launch_date', 'stage_date', 'event_date']) {
      if (form[dateKey]) form[dateKey] = String(form[dateKey]).slice(0, 10);
    }
    setOutputForm(form);
    setEditingOutput(record);
    setPresentationCertificate(null);
    setOutputError('');
    setCreatePathway(pathway);
  };

  const handleRequestCertificate = (pathway, record) => {
    if (!canRequestOutputCertificate(pathway, record)) return;
    setOutputDetail(null);
    if (pathway.key === 'publication') {
      setCertificateRequest({ type: 'published', subject: record });
    } else if (pathway.key === 'tech_transfer' && ['filed', 'granted'].includes(record.ip_status)) {
      setCertificateRequest({ type: 'ip_products', subject: record });
    }
  };

  const handleViewOutput = async (pathway) => {
    if (!pathway.viewRoute?.(proposal)) return;
    setOpen(false);
    setOutputDetail({ pathway, records: [] });
    setDetailLoading(true);
    setDetailError('');
    try {
      let records = [];
      if (pathway.key === 'publication') {
        const response = await publicationsApi.list({ publication_id: proposal.publication_id, per_page: 1 });
        records = response.data?.data || [];
      } else if (pathway.key === 'tech_transfer') {
        const response = await techTransferApi.find(proposal.tech_transfer_id);
        records = response.data ? [response.data] : [];
      } else if (pathway.key === 'commercialization') {
        const response = await commercializationApi.list({ proposal_id: proposal.id, per_page: 100 });
        records = (response.data?.data || []).filter(row => Number(row.id) === Number(proposal.commercialization_id));
      } else if (pathway.key === 'policy') {
        const response = await proposalsApi.policyUtilizations(proposal.id);
        records = response.data?.records || [];
      } else if (pathway.key === 'presentation') {
        const response = await disseminationApi.list({ proposal_id: proposal.id, type: 'conference_presentation', per_page: 100 });
        records = (response.data?.data || []).filter(row => Number(row.id) === Number(proposal.presentation_id));
      } else if (pathway.key === 'funding') {
        records = [{
          title: proposal.title,
          status: 'Self-Declared Funding Eligible',
          description: 'The researcher declared this completed study eligible for funding consideration. This is not a funding award or institutional verification.',
        }];
      }
      if (!records.length) throw new Error('The linked research output record could not be found.');
      setOutputDetail({ pathway, records });
    } catch (err) {
      setDetailError(err.response?.data?.error || err.message || 'Failed to load research output information.');
    } finally {
      setDetailLoading(false);
    }
  };

  if (!isCompleted && !savedOnly) return null;

  const visiblePathways = PATHWAYS
    .filter(pathway => !savedOnly || SAVED_PAPER_PATHWAYS.includes(pathway.key))
    .filter(pathway => canCreateOutput || pathway.viewRoute?.(proposal));
  if (!visiblePathways.length) return null;

  return (
    <>
      <div style={{ position: 'relative', display: 'inline-block' }}>
        <button
          ref={buttonRef}
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={toggleMenu}
          aria-haspopup="true"
          aria-expanded={open}
          aria-controls="post-research-pathways-menu"
          title="Manage research output pathways"
        >
          <i className="fas fa-diagram-project" style={{ fontSize: '0.72rem' }} />
          <span>Research Output</span>
          <i className="fas fa-chevron-down" style={{ fontSize: '0.62rem', opacity: 0.7 }} />
        </button>
      </div>

      {/* Floating Action Menu */}
      {open && (
        <div
          ref={menuRef}
          id="post-research-pathways-menu"
          role="menu"
          aria-label="Post-research pathways"
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            zIndex: 1050,
            width: menuPos.width,
            maxHeight: 'min(480px, calc(100vh - 24px))',
            overflowY: 'auto',
            background: '#ffffff',
            borderRadius: 8,
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
            border: '1px solid var(--border-color, #e2e8f0)',
            padding: '8px 0',
            animation: 'fadeIn 0.15s ease-out',
          }}
        >
          {/* Header */}
          <div style={{ padding: '8px 14px 6px', borderBottom: '1px solid var(--border-color-subtle, #f1f5f9)' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Translate Complete Paper
            </div>
            <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)', marginTop: 2 }}>
              Post-Research Pathways
            </div>
          </div>

          {/* Research Output pathways */}
          <div style={{ padding: '4px 0' }}>
            {visiblePathways.map(p => {
              const active = p.hasRecord(proposal);
              const viewRoute = p.viewRoute?.(proposal);
              return (
                <div key={p.key} style={{ position: 'relative' }}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleNavigate(p)}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                      width: '100%',
                      padding: viewRoute ? '8px 118px 8px 14px' : '8px 14px',
                      background: 'transparent',
                      border: 'none',
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'background 0.12s ease',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-card-hover, #f8fafc)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{
                      width: 28, height: 28, borderRadius: 6,
                      background: p.bg, color: p.color,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0, marginTop: 2,
                    }}>
                      <i className={`fas ${p.icon}`} style={{ fontSize: '0.78rem' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {p.label}
                        </span>
                        {active && (
                          <span style={{
                            fontSize: '0.65rem', fontWeight: 700, padding: '1px 5px',
                            borderRadius: 4, background: p.bg, color: p.color, whiteSpace: 'nowrap',
                          }}>
                            {p.badgeText}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.3, marginTop: 1 }}>
                        {p.sublabel}
                      </div>
                    </div>
                  </button>
                  {viewRoute && (
                    <button
                      type="button"
                      role="menuitem"
                      aria-label={`View ${p.label} information for ${proposal.title || 'research output'}`}
                      onClick={() => handleViewOutput(p)}
                      style={{
                        position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                        border: `1px solid ${p.border}`, borderRadius: 5, background: p.bg,
                        color: p.color, fontSize: '0.68rem', fontWeight: 700, padding: '5px 7px',
                        cursor: 'pointer', whiteSpace: 'nowrap',
                      }}
                    >
                      <i className="fas fa-eye" style={{ marginRight: 5 }} />
                      View Information
                    </button>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      )}


      <Modal
        open={publicationModalOpen}
        onClose={() => !publicationSaving && setPublicationModalOpen(false)}
        title={publicationEditing ? 'Edit Publication' : 'Add Publication'}
        size="md"
        footer={(
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setPublicationModalOpen(false)}
              disabled={publicationSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              form={`publication-form-${proposal.id}`}
              className="btn btn--primary"
              disabled={publicationSaving}
            >
              {publicationSaving ? <><i className="fas fa-spinner fa-spin" /> Saving...</> : (publicationEditing ? 'Save Changes' : 'Save Publication')}
            </button>
          </>
        )}
      >
        <form id={`publication-form-${proposal.id}`} onSubmit={handleCreatePublication}>
          <div style={{
            padding: 12, marginBottom: 16, borderRadius: 7,
            background: 'rgba(16, 185, 129, 0.08)', color: '#047857', fontSize: '0.8rem',
          }}>
            <i className="fas fa-link" style={{ marginRight: 7 }} />
            This publication will be linked to the completed research automatically.
          </div>

          {publicationError && <div className="alert alert--danger" style={{ marginBottom: 14 }}>{publicationError}</div>}

          <div className="form-group">
            <label className="form-label" htmlFor={`publication-title-${proposal.id}`}>Publication Title *</label>
            <input
              id={`publication-title-${proposal.id}`}
              className="form-input"
              type="text"
              value={publicationForm.title}
              onChange={handlePublicationChange('title')}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label" htmlFor={`publication-type-${proposal.id}`}>Publication Type *</label>
              <select
                id={`publication-type-${proposal.id}`}
                className="form-input"
                value={publicationForm.publication_type}
                onChange={handlePublicationChange('publication_type')}
                required
              >
                {Object.entries(PUBLICATION_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label" htmlFor={`publication-date-${proposal.id}`}>Date Published *</label>
              <input
                id={`publication-date-${proposal.id}`}
                className="form-input"
                type="date"
                min="1900-01-01"
                max={new Date().toISOString().slice(0, 10)}
                value={publicationForm.publication_date}
                onChange={handlePublicationChange('publication_date')}
                required
              />
            </div>
          </div>

          {publicationForm.publication_type === 'journal_article' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor={`journal-name-${proposal.id}`}>Journal Name</label>
                <input
                  id={`journal-name-${proposal.id}`}
                  className="form-input"
                  type="text"
                  value={publicationForm.journal_name}
                  onChange={handlePublicationChange('journal_name')}
                  placeholder="e.g. Philippine Journal of Science"
                />
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`volume-no-${proposal.id}`}>Volume No.</label>
                  <input id={`volume-no-${proposal.id}`} className="form-input" type="text" value={publicationForm.volume_no} onChange={handlePublicationChange('volume_no')} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`issue-no-${proposal.id}`}>Issue No.</label>
                  <input id={`issue-no-${proposal.id}`} className="form-input" type="text" value={publicationForm.issue_no} onChange={handlePublicationChange('issue_no')} />
                </div>
              </div>
            </>
          )}

          {publicationForm.publication_type === 'conference_proceedings' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor={`conference-name-${proposal.id}`}>Conference Name</label>
                <input id={`conference-name-${proposal.id}`} className="form-input" type="text" value={publicationForm.conference_name} onChange={handlePublicationChange('conference_name')} />
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`conference-date-${proposal.id}`}>Date of Conference</label>
                  <input id={`conference-date-${proposal.id}`} className="form-input" type="date" value={publicationForm.conference_date} onChange={handlePublicationChange('conference_date')} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`proceedings-publisher-${proposal.id}`}>Publisher</label>
                  <input id={`proceedings-publisher-${proposal.id}`} className="form-input" type="text" value={publicationForm.publisher} onChange={handlePublicationChange('publisher')} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`conference-location-${proposal.id}`}>Conference Location</label>
                <input id={`conference-location-${proposal.id}`} className="form-input" type="text" value={publicationForm.conference_location} onChange={handlePublicationChange('conference_location')} />
              </div>
            </>
          )}

          {(publicationForm.publication_type === 'book_chapter' || publicationForm.publication_type === 'book') && (
            <div className="form-group">
              <label className="form-label" htmlFor={`publisher-${proposal.id}`}>Publisher</label>
              <input id={`publisher-${proposal.id}`} className="form-input" type="text" value={publicationForm.publisher} onChange={handlePublicationChange('publisher')} />
            </div>
          )}

          {publicationForm.publication_type === 'book' && (
            <div className="form-group">
              <label className="form-label" htmlFor={`isbn-${proposal.id}`}>ISBN</label>
              <input id={`isbn-${proposal.id}`} className="form-input" type="text" value={publicationForm.isbn} onChange={handlePublicationChange('isbn')} />
            </div>
          )}

          <fieldset className="form-group" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="form-label">Indexing *</legend>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', padding: '4px 0' }}>
              {Object.entries(PUBLICATION_INDEX_TYPES).map(([value, label]) => (
                <label key={value} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.875rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={publicationForm.index_types.includes(value)}
                    onChange={() => setPublicationForm(current => ({
                      ...current, index_types: toggleIndexType(current.index_types, value),
                    }))}
                  />
                  {label}
                </label>
              ))}
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: 2 }}>
              Select all that apply. Non-indexed can only be chosen on its own.
            </div>
          </fieldset>

          <div className="form-group">
            <label className="form-label" htmlFor={`publication-url-${proposal.id}`}>Publication URL</label>
            <input
              id={`publication-url-${proposal.id}`}
              className="form-input"
              type="url"
              value={publicationForm.url}
              onChange={handlePublicationChange('url')}
              placeholder="https://..."
            />
          </div>

          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Status will be saved as <strong>Published</strong>. You can add co-authors, documents, and other details from the publication record later.
          </div>
        </form>
      </Modal>

      <Modal
        open={!!createPathway}
        onClose={() => {
          if (!outputSaving) {
            setCreatePathway(null);
            setPresentationCertificate(null);
          }
        }}
        title={createPathway
          ? (editingOutput ? `Edit ${createPathway.label}` : (createPathway.createTitle || `Add ${createPathway.label}`))
          : 'Research Output'}
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => { setCreatePathway(null); setPresentationCertificate(null); }} disabled={outputSaving}>
              Cancel
            </button>
            <button type="submit" form={`research-output-form-${proposal.id}`} className="btn btn--primary" disabled={outputSaving}>
              {outputSaving
                ? <><i className="fas fa-spinner fa-spin" /> Saving...</>
                : (editingOutput ? 'Save Changes' : (createPathway?.saveLabel || 'Save Research Output'))}
            </button>
          </>
        )}
      >
        <form id={`research-output-form-${proposal.id}`} onSubmit={handleCreateOutput}>
          <div style={{
            padding: 12, marginBottom: 16, borderRadius: 7,
            background: createPathway?.bg || 'var(--bg-card-hover)',
            color: createPathway?.color || 'var(--text-primary)', fontSize: '0.8rem',
          }}>
            <i className="fas fa-link" style={{ marginRight: 7 }} />
            This output will be linked to <strong>{proposal.title}</strong> automatically.
          </div>

          {outputError && <div className="alert alert--danger" style={{ marginBottom: 14 }}>{outputError}</div>}

          {createPathway?.key === 'tech_transfer' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor={`transfer-title-${proposal.id}`}>Technology / Output Title *</label>
                <input id={`transfer-title-${proposal.id}`} className="form-input" value={outputForm.title || ''} onChange={handleOutputChange('title')} required />
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`transfer-stage-${proposal.id}`}>Stage *</label>
                  <select id={`transfer-stage-${proposal.id}`} className="form-input" value={outputForm.stage || ''} onChange={handleOutputChange('stage')} required>
                    {Object.entries(TECH_TRANSFER_STAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`ip-status-${proposal.id}`}>IP Status</label>
                  <select id={`ip-status-${proposal.id}`} className="form-input" value={outputForm.ip_status || ''} onChange={handleOutputChange('ip_status')}>
                    {Object.entries(IP_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`ip-type-${proposal.id}`}>IP Type</label>
                  <select id={`ip-type-${proposal.id}`} className="form-input" value={outputForm.ip_type || ''} onChange={handleOutputChange('ip_type')}>
                    <option value="">Not specified</option>
                    {Object.entries(IP_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`transfer-mode-${proposal.id}`}>Transfer Mode</label>
                  <select id={`transfer-mode-${proposal.id}`} className="form-input" value={outputForm.transfer_mode || ''} onChange={handleOutputChange('transfer_mode')}>
                    <option value="">Not specified</option>
                    {Object.entries(TRANSFER_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`transfer-partner-${proposal.id}`}>Partner</label>
                  <input id={`transfer-partner-${proposal.id}`} className="form-input" value={outputForm.partner_name || ''} onChange={handleOutputChange('partner_name')} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`transfer-partner-type-${proposal.id}`}>Partner Type</label>
                  <select id={`transfer-partner-type-${proposal.id}`} className="form-input" value={outputForm.partner_type || ''} onChange={handleOutputChange('partner_type')}>
                    <option value="">Not specified</option>
                    {Object.entries(PARTNER_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`transfer-description-${proposal.id}`}>Description / Remarks</label>
                <textarea id={`transfer-description-${proposal.id}`} className="form-input" rows={3} value={outputForm.description || ''} onChange={handleOutputChange('description')} />
              </div>
            </>
          )}

          {createPathway?.key === 'funding' && (
            <div style={{ padding: 16, border: '1px solid var(--border-color-subtle)', borderRadius: 8 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Self-Declaration of Funding Eligibility</div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                By confirming, you declare that this completed research may be considered for external funding.
                This does not represent a funding award or institutional verification.
              </div>
            </div>
          )}

          {createPathway?.key === 'commercialization' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor={`product-name-${proposal.id}`}>Product / Output Name *</label>
                <input id={`product-name-${proposal.id}`} className="form-input" value={outputForm.product_name || ''} onChange={handleOutputChange('product_name')} required />
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`commercial-stage-${proposal.id}`}>Stage *</label>
                  <select id={`commercial-stage-${proposal.id}`} className="form-input" value={outputForm.stage || ''} onChange={handleOutputChange('stage')} required>
                    {Object.entries(COMMERCIALIZATION_STAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`readiness-level-${proposal.id}`}>Readiness Level (1-9)</label>
                  <input id={`readiness-level-${proposal.id}`} className="form-input" type="number" min="1" max="9" value={outputForm.readiness_level || ''} onChange={handleOutputChange('readiness_level')} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`commercial-market-${proposal.id}`}>Target Market</label>
                  <input id={`commercial-market-${proposal.id}`} className="form-input" value={outputForm.market || ''} onChange={handleOutputChange('market')} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`commercial-launch-${proposal.id}`}>Launch Date</label>
                  <input id={`commercial-launch-${proposal.id}`} className="form-input" type="date" max={new Date().toISOString().slice(0, 10)} value={outputForm.launch_date || ''} onChange={handleOutputChange('launch_date')} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`commercial-partner-${proposal.id}`}>Partner</label>
                  <input id={`commercial-partner-${proposal.id}`} className="form-input" value={outputForm.partner_name || ''} onChange={handleOutputChange('partner_name')} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`commercial-partner-type-${proposal.id}`}>Partner Type</label>
                  <select id={`commercial-partner-type-${proposal.id}`} className="form-input" value={outputForm.partner_type || ''} onChange={handleOutputChange('partner_type')}>
                    <option value="">Not specified</option>
                    {Object.entries(PARTNER_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`commercial-description-${proposal.id}`}>Description</label>
                <textarea id={`commercial-description-${proposal.id}`} className="form-input" rows={3} value={outputForm.description || ''} onChange={handleOutputChange('description')} />
              </div>
            </>
          )}

          {createPathway?.key === 'policy' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor={`policy-title-${proposal.id}`}>Policy or Recommendation *</label>
                <input id={`policy-title-${proposal.id}`} className="form-input" maxLength={300} value={outputForm.title || ''} onChange={handleOutputChange('title')} required />
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`policy-stage-${proposal.id}`}>Stage *</label>
                  <select id={`policy-stage-${proposal.id}`} className="form-input" value={outputForm.stage || ''} onChange={handleOutputChange('stage')} required>
                    {Object.entries(POLICY_STAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`policy-date-${proposal.id}`}>Date Reached</label>
                  <input id={`policy-date-${proposal.id}`} className="form-input" type="date" value={outputForm.stage_date || ''} onChange={handleOutputChange('stage_date')} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`policy-stakeholder-${proposal.id}`}>Stakeholder</label>
                <input id={`policy-stakeholder-${proposal.id}`} className="form-input" maxLength={200} value={outputForm.stakeholder || ''} onChange={handleOutputChange('stakeholder')} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`policy-description-${proposal.id}`}>Evidence and Notes</label>
                <textarea id={`policy-description-${proposal.id}`} className="form-input" rows={3} maxLength={1000} value={outputForm.description || ''} onChange={handleOutputChange('description')} />
              </div>
            </>
          )}

          {createPathway?.key === 'presentation' && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor={`presentation-title-${proposal.id}`}>Presentation Title *</label>
                <input id={`presentation-title-${proposal.id}`} className="form-input" value={outputForm.title || ''} onChange={handleOutputChange('title')} required />
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`presentation-type-${proposal.id}`}>Presentation Type *</label>
                  <select id={`presentation-type-${proposal.id}`} className="form-input" value={outputForm.presentation_type || ''} onChange={handleOutputChange('presentation_type')} required>
                    {Object.entries(PRESENTATION_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`conference-status-${proposal.id}`}>Status *</label>
                  <select id={`conference-status-${proposal.id}`} className="form-input" value={outputForm.conference_status || ''} onChange={handleOutputChange('conference_status')} required>
                    {Object.entries(CONFERENCE_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`presentation-venue-${proposal.id}`}>Conference / Venue</label>
                  <input id={`presentation-venue-${proposal.id}`} className="form-input" value={outputForm.venue_or_outlet || ''} onChange={handleOutputChange('venue_or_outlet')} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label" htmlFor={`presentation-date-${proposal.id}`}>Event Date</label>
                  <input id={`presentation-date-${proposal.id}`} className="form-input" type="date" value={outputForm.event_date || ''} onChange={handleOutputChange('event_date')} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`presentation-organizer-${proposal.id}`}>Organizer</label>
                <input id={`presentation-organizer-${proposal.id}`} className="form-input" value={outputForm.organizer || ''} onChange={handleOutputChange('organizer')} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`presentation-url-${proposal.id}`}>External URL</label>
                <input id={`presentation-url-${proposal.id}`} className="form-input" type="url" value={outputForm.url || ''} onChange={handleOutputChange('url')} placeholder="https://..." />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`presentation-description-${proposal.id}`}>Description</label>
                <textarea id={`presentation-description-${proposal.id}`} className="form-input" rows={3} value={outputForm.description || ''} onChange={handleOutputChange('description')} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor={`presentation-certificate-${proposal.id}`}>Certificate of Presentation</label>
                {editingOutput?.documents?.find(document => document.doc_type === 'certificate') && !presentationCertificate && (
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: '0 0 var(--space-2)' }}>
                    Current file: {editingOutput.documents.find(document => document.doc_type === 'certificate').file_name}
                  </p>
                )}
                <input
                  id={`presentation-certificate-${proposal.id}`}
                  className="form-input"
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={outputSaving}
                  onChange={event => {
                    const file = event.target.files?.[0] || null;
                    if (file && !file.name.toLowerCase().endsWith('.pdf')) {
                      setOutputError('Certificate of Presentation must be a PDF file.');
                      setPresentationCertificate(null);
                      event.target.value = '';
                      return;
                    }
                    if (file && file.size > 10 * 1024 * 1024) {
                      setOutputError('Certificate of Presentation must not exceed 10 MB.');
                      setPresentationCertificate(null);
                      event.target.value = '';
                      return;
                    }
                    setOutputError('');
                    setPresentationCertificate(file);
                  }}
                />
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: 'var(--space-2) 0 0' }}>
                  Optional PDF, up to 10 MB. Uploading a new certificate replaces the current certificate.
                </p>
              </div>
            </>
          )}
        </form>
      </Modal>

      <Modal
        open={!!outputDetail}
        onClose={() => setOutputDetail(null)}
        title={outputDetail ? DETAIL_TITLES[outputDetail.pathway.key] : 'Research Output Details'}
        size="lg"
        footer={(
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <div>
              {canCreateOutput && outputDetail?.records?.length === 1 && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => handleEditOutput(outputDetail.pathway, outputDetail.records[0])}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <i className="fas fa-pencil" /> Edit Record
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {canCreateOutput && outputDetail?.records?.length === 1 && canRequestOutputCertificate(outputDetail.pathway, outputDetail.records[0]) && (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => handleRequestCertificate(outputDetail.pathway, outputDetail.records[0])}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <i className="fas fa-certificate" /> Request Certificate
                </button>
              )}
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOutputDetail(null)}>
                Close
              </button>
            </div>
          </div>
        )}
      >
        {detailLoading ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
            <span className="spinner spinner--sm" /> Loading information…
          </div>
        ) : detailError ? (
          <div className="alert alert--danger">{detailError}</div>
        ) : outputDetail?.records.map((record, index) => {
          const pathway = outputDetail.pathway;
          const authorName = outputAuthorName(proposal, record);
          const coAuthors = String(record.co_author_names || proposal.co_authors || '')
            .split(',').map(name => name.trim()).filter(Boolean);
          const status = outputStatus(pathway, record);
          const documents = Array.isArray(record.documents) ? record.documents : [];
          const filePath = record.file_path || record.document_path;
          return (
            <div
              key={record.id || index}
              style={{
                display: 'flex', flexDirection: 'column', gap: 20,
                paddingBottom: index < outputDetail.records.length - 1 ? 20 : 0,
                marginBottom: index < outputDetail.records.length - 1 ? 20 : 0,
                borderBottom: index < outputDetail.records.length - 1 ? '1px solid var(--border-color)' : 'none',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '2px 8px', borderRadius: 999, fontSize: '0.7rem', fontWeight: 600,
                    background: pathway.bg, color: pathway.color, border: `1px solid ${pathway.border}`,
                  }}>
                    <i className={`fas ${pathway.icon}`} /> {pathway.label}
                  </span>
                  {record.publication_type && (
                    <span className="badge badge--sm" style={{ background: 'rgba(37,99,235,0.08)', color: '#2563eb' }}>
                      {humanize(record.publication_type)}
                    </span>
                  )}
                  {record.presentation_type && (
                    <span className="badge badge--sm" style={{ background: 'rgba(37,99,235,0.08)', color: '#2563eb' }}>
                      {humanize(record.presentation_type)}
                    </span>
                  )}
                  {record.verification_status && (
                    <span className="badge badge--sm" style={outputStatusStyle(record.verification_status)}>
                      <i className="fas fa-circle" style={{ fontSize: '0.38rem', marginRight: 4 }} />
                      {humanize(record.verification_status)}
                    </span>
                  )}
                  <span className="badge badge--sm" style={outputStatusStyle(status)}>
                    {humanize(status)}
                  </span>
                </div>

                <h2 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.4, margin: 0 }}>
                  {record.title || record.product_name || pathway.label}
                </h2>
                {canCreateOutput && outputDetail.records.length > 1 && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => handleEditOutput(pathway, record)}
                    >
                      <i className="fas fa-pencil" /> Edit This Record
                    </button>
                    {canRequestOutputCertificate(pathway, record) && (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => handleRequestCertificate(pathway, record)}
                      >
                        <i className="fas fa-certificate" /> Request Certificate
                      </button>
                    )}
                  </div>
                )}
                <div style={{ marginTop: 8, fontSize: '0.8125rem', color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fas fa-link" />
                  <span>Originated from research: <strong>{proposal.title}</strong></span>
                </div>
              </div>

              <div style={{
                background: 'var(--bg-card-hover, #f9fafb)',
                border: '1px solid var(--border-color-subtle, #e5e7eb)',
                borderRadius: 8, padding: 16,
                display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 16,
              }}>
                {(DETAIL_FIELDS[pathway.key] || []).filter(([key]) => key !== 'url').map(([key, label]) => (
                  <div key={key}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                      {label}
                    </div>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-primary)', marginTop: 2, overflowWrap: 'anywhere' }}>
                      {displayValue(key, record[key])}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <h3 style={{ fontSize: '0.875rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', margin: '0 0 10px', letterSpacing: '0.05em' }}>
                  Authors & Contributors
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 14px', borderRadius: 8, background: '#fff', border: '1px solid var(--border-color)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 32, height: 32, borderRadius: '50%',
                        background: 'rgba(37,99,235,0.1)', color: 'var(--color-primary)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem',
                      }}>
                        {authorName[0] || 'A'}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)' }}>{authorName}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {record.department || proposal.department ? `${record.department || proposal.department}, EVSU` : 'Eastern Visayas State University'}
                        </div>
                      </div>
                    </div>
                    <span className="badge badge--sm" style={{ background: 'rgba(37,99,235,0.1)', color: 'var(--color-primary)', fontWeight: 600 }}>
                      Lead Author
                    </span>
                  </div>
                  {coAuthors.filter(name => name !== authorName).map((name, coIndex) => (
                    <div key={`${name}-${coIndex}`} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '8px 14px', borderRadius: 8, background: '#fff', border: '1px solid var(--border-color)',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 28, height: 28, borderRadius: '50%', background: 'rgba(14,165,233,0.1)', color: '#0284c7',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: '0.75rem',
                        }}>{name[0] || 'C'}</div>
                        <div style={{ fontWeight: 500, fontSize: '0.84rem', color: 'var(--text-primary)' }}>{name}</div>
                      </div>
                      <span style={{ fontSize: '0.7rem', color: '#0284c7', fontWeight: 600 }}>Co-Author</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: '0.875rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', margin: '0 0 10px', letterSpacing: '0.05em' }}>
                  Files & External Links
                </h3>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  {filePath && (
                    <a href={filePath.startsWith('/') ? filePath : `/${filePath}`} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm" style={{ textDecoration: 'none' }}>
                      <i className="fas fa-file" style={{ marginRight: 6 }} /> View Attached File
                    </a>
                  )}
                  {documents.filter(document => document.file_path).map((document, documentIndex) => (
                    <a key={document.id || documentIndex} href={document.file_path?.startsWith('/') ? document.file_path : `/${document.file_path}`} target="_blank" rel="noopener noreferrer" className="btn btn--secondary btn--sm" style={{ textDecoration: 'none' }}>
                      <i className="fas fa-file" style={{ marginRight: 6 }} /> {humanize(document.doc_type || `Document ${documentIndex + 1}`)}
                    </a>
                  ))}
                  {record.url && (
                    <a href={record.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--sm" style={{ textDecoration: 'none' }}>
                      <i className="fas fa-external-link-alt" style={{ marginRight: 6, color: '#0284c7' }} /> Open External Link
                    </a>
                  )}
                  {!filePath && !documents.some(document => document.file_path) && !record.url && (
                    <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      No files or external links attached
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </Modal>

      {certificateRequest && (
        <RequestCertificateModal
          open
          onClose={() => setCertificateRequest(null)}
          certificateType={certificateRequest.type}
          subject={certificateRequest.subject}
        />
      )}
    </>
  );
}
