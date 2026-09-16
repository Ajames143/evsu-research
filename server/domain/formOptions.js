/**
 * Submission form option lists (migration 044).
 *
 * The four classification sections of the EVSU R&D Proposal Submission form —
 * Sustainable Development Goal (Goal → Target → Indicator), Cluster, Priority
 * Agenda and Socioeconomic Objective — held as data rather than as hard-coded
 * arrays in the client bundle, so an admin can edit them at runtime.
 */

// The sections the submission form renders. An unknown list_key is rejected
// rather than silently creating an orphan list nothing displays.
const LIST_KEYS = [
  'sdg_goal', 'sdg_target', 'sdg_indicator',
  'cluster', 'priority_agenda', 'socioeconomic_objective',
  'type_of_research',
];

// Lists whose rows hang off a parent: a target belongs to a goal, an indicator
// to a target. The three flat lists have no parent.
const PARENT_LIST = { sdg_target: 'sdg_goal', sdg_indicator: 'sdg_target' };

// The two submission forms a catalogue row can belong to (migration 054).
// Every option is scoped to exactly one, so editing one form's catalogue
// never touches the other's.
const FORM_TYPES = ['proposal', 'complete_paper'];

const MAX_LABEL = 1000;
const MAX_CODE  = 20;

module.exports = { LIST_KEYS, PARENT_LIST, FORM_TYPES, MAX_LABEL, MAX_CODE };
