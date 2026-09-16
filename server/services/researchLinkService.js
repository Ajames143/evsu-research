const links = require('../repositories/researchLinkRepository');
const proposals = require('../repositories/proposalRepository');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isManager, isScoped } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');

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

    return { submission_type: research.submission_type, parent, papers, publications, can_link: canLink, options };
  },

  /** Sets (or clears, with null) the proposal a complete paper completes. */
  async setParent(id, body, user) {
    const research = await loadResearch(id);
    await assertMayLink(user, research);
    if (research.submission_type !== 'complete_paper') {
      throw new BadRequestError('Only a complete paper is linked to the proposal it completes.');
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
