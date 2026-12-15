/**
 * The M&E Officer workspace (role `monitoring_viewer`), in one place.
 *
 * The sidebar builds its menu from OFFICER_NAV and App.jsx guards routes with
 * isOfficerPath, so a page added here appears in the menu and becomes
 * reachable together. The server keeps its own allowlist of API calls in
 * server/domain/meOfficerAccess.js; a page added here that calls a new
 * endpoint must be added there too, or it will get a 403.
 */

export const OFFICER_HOME = '/monitoring/dashboard';

/** [section, [[label, path, icon], ...]] */
export const OFFICER_NAV = [
  ['Overview', [['Dashboard', OFFICER_HOME, 'fa-th-large']]],
  ['Research Monitoring', [
    ['Faculty Researchers', '/faculty', 'fa-users'],
    ['Research Records', '/monitoring', 'fa-chart-line'],
  ]],
  ['Monitoring and Evaluation', [
    ['Accomplishments', '/verification', 'fa-award'],
    ['Requirement Compliance', '/research-requirements/compliance', 'fa-list-check'],
  ]],
  ['Account', [['Notifications', '/notifications', 'fa-bell'], ['Profile Settings', '/settings', 'fa-cog']]],
];

const MENU_PATHS = new Set(OFFICER_NAV.flatMap(([, links]) => links.map(([, path]) => path)));

/** Detail pages the officer reaches from the menu pages, not from the menu itself. */
const DETAIL_PAGES = [
  /^\/monitoring\/projects\/[1-9]\d*$/,
  /^\/faculty\/[1-9]\d*$/,
  /^\/verification\/[a-z_]+\/[1-9]\d*$/,
];

export function isOfficerPath(pathname) {
  return MENU_PATHS.has(pathname) || DETAIL_PAGES.some(pattern => pattern.test(pathname));
}
