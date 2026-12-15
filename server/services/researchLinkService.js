const links = require('../repositories/researchLinkRepository');
const proposals = require('../repositories/proposalRepository');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isManager, isScoped } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const OpportunityService = require('./opportunityService');
const { buildLifecycle } = require('../domain/lifecycle');

/**
 * Links a research project across its records: complete paper -> proposal, and
 * publication -> proposal or complete paper. Linking says which record reports
 * which work; it changes no content, so nothing goes back for verification.
 */

async function loadResearch(id) {
  const research = await links.findResearch(id);
  if (!research) throw new NotFoundError('Research record not found.');
  return research;
}

/**
 * An accepted complete paper (In-House Review passed) is the finish of its
 * proposal: the two are one study, and the proposal is hidden from the lists
 * because of that link (HAS_ACCEPTED_PAPER). So the link is fixed from then on.
 */
function isAcceptedPaper(research) {
  return research.submission_type === 'complete_paper'
    && (research.stage === 'completed' || research.status === 'completed');
}

function mayLink(user, research) {
  return isManager(user) || research.instructor_id === user.instructor_id;
}

async function assertMayLink(user, research) {
  if (!mayLink(user, research)) throw new ForbiddenError('Only the researcher or ORME can link this record.');
  await OrgScopeService.assertCovers(user, research.instructor_id);
}

/** Same rule as viewing the proposal: oversight roles, the owner, or a listed author. */
async function assertMayRead(user, research) {
  if (!isScoped(user)) return OrgScopeService.assertCovers(user, research.instructor_id);
  if (research.instructor_id === user.instructor_id) return;
  if (await proposals.findAuthorship(research.id, user.instructor_id)) return;
  throw new ForbiddenError('Access denied.');
}

const ResearchLinkService = {
  /** Everything linked to a research record, plus what could be linked. */
  async get(id, user) {
    const research = await loadResearch(id);
    await assertMayRead(user, research);

    const parent = research.parent_proposal_id ? await links.findParent(research.parent_proposal_id) : null;
    const papers = research.submission_type === 'proposal' ? await links.findPapers(id) : [];

    // The whole project's publications: this record's, its papers', its proposal's.
    const researchIds = [id, ...papers.map(p => p.id), ...(parent ? [parent.id] : [])];
    const publications = await links.findPublications(researchIds);

    const canLink = mayLink(user, research);
    const options = canLink ? {
      parents: research.submission_type === 'complete_paper'
        ? await links.findParentOptions(research.instructor_id, id) : [],
      publications: await links.findUnlinkedPublications(research.instructor_id),
    } : null;

    return {
      submission_type: research.submission_type, paper_accepted: isAcceptedPaper(research),
      parent, papers, publications, can_link: canLink, options,
    };
  },

  /** Sets (or clears, with null) the proposal a complete paper completes. */
  async setParent(id, body, user) {
    const research = await loadResearch(id);
    await assertMayLink(user, research);
    if (research.submission_type !== 'complete_paper') {
      throw new BadRequestError('Only a complete paper is linked to the proposal it completes.');
    }
    if (isAcceptedPaper(research) && research.parent_proposal_id) {
      throw new BadRequestError('This paper has been accepted, so it stays linked to the proposal it completes.');
    }

    const raw = body.parent_proposal_id;
    const parentId = raw == null || raw === '' ? null : Number(raw);
    if (parentId !== null) {
      const parent = Number.isInteger(parentId) ? await links.findResearch(parentId) : null;
      if (!parent || parent.submission_type !== 'proposal') throw new BadRequestError('Choose one of the proposals listed.');
      if (parent.instructor_id !== research.instructor_id) {
        throw new BadRequestError('A complete paper can only complete a proposal by the same researcher.');
      }
    }

    await links.setParent(id, parentId);
    return { oldValues: { parent_proposal_id: research.parent_proposal_id }, newValues: { parent_proposal_id: parentId } };
  },

  /**
   * The Research Lifecycle Profile: the whole project (proposal plus complete
   * papers) on every track at once, with its opportunity ratings.
   */
  async lifecycle(id, user) {
    const research = await links.findLifecycleResearch(id);
    if (!research) throw new NotFoundError('Research record not found.');
    await assertMayRead(user, research);

    const proposal = research.submission_type === 'proposal'
      ? research
      : (research.parent_proposal_id ? await links.findLifecycleResearch(research.parent_proposal_id) : null);
    const papers = proposal
      ? await links.findLifecyclePapers(proposal.id)
      : [research];

    const ids = [...new Set([...(proposal ? [proposal.id] : []), ...papers.map(p => p.id)])];
    const [outputs, lastConfirmed, opportunities] = await Promise.all([
      links.findLifecycleOutputs(ids),
      links.lastConfirmed(ids),
      OpportunityService.get(proposal ? proposal.id : research.id, user),
    ]);

    const { tracks, follow_ups } = buildLifecycle({
      proposal, papers, ...outputs,
      publishedFlag: [proposal, ...papers].some(r => r && Number(r.is_published_study) === 1),
    });

    const stamps = [proposal, ...papers, ...Object.values(outputs).flat()]
      .filter(Boolean).map(r => r.updated_at).filter(Boolean).map(d => new Date(d).getTime());

    return {
      project: {
        proposal: proposal ? { id: proposal.id, title: proposal.title, reference_code: proposal.reference_code, stage: proposal.stage,
          // A draft proposal already presented reads Ongoing (domain/proposalFilters.js).
          presented: Number(proposal.is_presented_draft) === 1 } : null,
        papers: papers.map(p => ({ id: p.id, title: p.title, reference_code: p.reference_code })),
      },
      tracks,
      follow_ups,
      opportunities: opportunities.dimensions.map(d => ({ dimension: d.dimension, label: d.label, rating: d.official_rating })),
      last_update: stamps.length ? new Date(Math.max(...stamps)).toISOString() : null,
      last_confirmed: lastConfirmed || null,
    };
  },

  async linkPublication(id, publicationId, user) {
    const research = await loadResearch(id);
    await assertMayLink(user, research);

    const publication = await links.findPublication(publicationId);
    if (!publication) throw new NotFoundError('Publication not found.');
    if (publication.instructor_id !== research.instructor_id) {
      throw new BadRequestError('A publication can only be linked to research by the same researcher.');
    }

    await links.setPublicationResearch(publicationId, id);
    return { publication_id: publicationId, proposal_id: id };
  },

  async unlinkPublication(id, publicationId, user) {
    const research = await loadResearch(id);
    await assertMayLink(user, research);

    const publication = await links.findPublication(publicationId);
    if (!publication || publication.proposal_id !== id) {
      throw new NotFoundError('That publication is not linked to this research.');
    }

    await links.setPublicationResearch(publicationId, null);
    return { publication_id: publicationId, proposal_id: null };
  },
};

module.exports = ResearchLinkService;
