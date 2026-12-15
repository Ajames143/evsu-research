/**
 * The page a record was opened from, so its Back link returns there — with the
 * tab and filters that were showing — instead of always to Research.
 *
 * AppLayout calls rememberPage() on every navigation. Only list-like pages are
 * remembered: a record page, or a form (create / edit / add), never is, so
 * saving an edit and landing back on the record does not make Back reopen the
 * form, and moving from one linked record to another keeps the original list.
 * Kept in sessionStorage so it survives a reload of the record, per tab.
 */

const STORAGE_KEY = 'rmeims_previous_page';

const NOT_A_LIST = [
  /^\/research\/create/,
  /^\/research\/\d+(\/|$)/,           // a record, or its edit form
  /^\/monitoring\/projects\//,
  /^\/faculty\/create/,
];
const FORM_VIEWS = /[?&]view=(add|new|new-paper)\b/;

const TAB_LABELS = {
  proposal: 'Proposals',
  complete_paper: 'Complete Papers',
  ongoing: 'Ongoing',
};

const PAGE_LABELS = [
  [/^\/reviews/, 'Hearing & In-House'],
  [/^\/research\/hub/, 'Research'],
  [/^\/research$/, 'Research'],
  [/^\/research-output/, 'Research Output'],
  [/^\/monitoring/, 'Monitoring'],
  [/^\/verification/, 'Verification'],
  [/^\/needs-attention/, 'Needs Attention'],
  [/^\/notifications/, 'Notifications'],
  [/^\/faculty\//, 'Faculty Profile'],
  [/^\/faculty$/, 'Faculty'],
  [/^\/reports/, 'Reports'],
  [/^\/chat/, 'Messages'],
  [/^\/(dashboard)?$/, 'Dashboard'],
];

function isListPage(pathname, search = '') {
  return !NOT_A_LIST.some(pattern => pattern.test(pathname)) && !FORM_VIEWS.test(search);
}

/** Called on every navigation; keeps the last list-like page. */
export function rememberPage(pathname, search = '') {
  if (!isListPage(pathname, search)) return;
  try { sessionStorage.setItem(STORAGE_KEY, pathname + search); } catch { /* storage unavailable */ }
}

/** A readable name for a remembered page: the Research tab when there is one. */
export function pageLabel(path) {
  const [pathname, search = ''] = path.split('?');
  if (pathname === '/research') {
    const type = new URLSearchParams(search).get('type');
    if (TAB_LABELS[type]) return TAB_LABELS[type];
  }
  return PAGE_LABELS.find(([pattern]) => pattern.test(pathname))?.[1] || 'Back';
}

/**
 * Where a record page's Back link goes, and what it says.
 * @param {string} fallback - used when nothing was remembered (a pasted link)
 */
export function previousPage(fallback = '/research') {
  let path = null;
  try { path = sessionStorage.getItem(STORAGE_KEY); } catch { /* storage unavailable */ }
  const to = path || fallback;
  return { to, label: pageLabel(to) };
}
