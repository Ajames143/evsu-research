import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { budgetApi } from '../api/budgetApi';
import { formatDate, rowNumber } from '../utils/helpers.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';
import FilterBar from '../components/ui/FilterBar.jsx';
import AnalyticsPanel from '../components/ui/AnalyticsPanel.jsx';
import ListViewBar, { useExport } from '../components/ui/ListViewBar.jsx';
import { useFilters, useUrlState } from '../hooks/useFilters.js';

/** Query keys this page filters on — server/domain/budgetFilters.js. */
const FILTER_FIELDS = {
  search: 'text',
  campus: 'list',
  college: 'list',
  cycle_year: 'value',
  category: 'list',
  approval_status: 'list',
  date_from: 'value',
  date_to: 'value',
  amount_min: 'text',
  amount_max: 'text',
};

const STATUS_LABELS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

const toOptions = (rows = [], labels) => rows.map(r => ({ value: r.value, label: labels?.[r.value] ?? r.value, count: r.count }));

/** Spending breakdowns measure pesos, not rows. allocation_category filters the same category key. */
const BREAKDOWNS = [
  { key: 'allocation_category', filterKey: 'category', title: 'Allocated by category', metric: 'sum' },
  { key: 'category',        title: 'Spent by category', hint: 'Budget line each expenditure is charged to', metric: 'sum' },
  { key: 'approval_status', title: 'Claims by status', metric: 'sum', label: v => STATUS_LABELS[v] || v },
  { key: 'campus',          title: 'Spent by campus', metric: 'sum' },
  { key: 'college',         title: 'Spent by college / school', metric: 'sum' },
];

const emptyLineForm = { proposal_id: '', category: '', allocated_amount: '', notes: '' };
const emptyExpenseForm = { proposal_id: '', budget_line_id: '', amount: '', expense_date: '', description: '', reference_no: '' };

function peso(n) {
  return `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function Budget() {
  const { user } = useAuth();
  const canManage = ['admin', 'coordinator'].includes(user?.role);

  const [flash, setFlash] = useState(null);
  const [showLineForm, setShowLineForm] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [lineForm, setLineForm] = useState(emptyLineForm);
  const [expenseForm, setExpenseForm] = useState(emptyExpenseForm);
  const [saving, setSaving] = useState(false);

  // Filters live in the URL. One set of params goes to both lists and the
  // analytics; each endpoint reads the keys that apply to it.
  const filters = useFilters(FILTER_FIELDS);
  const { filterParams, values } = filters;
  const [viewParam, setView] = useUrlState('view', 'list');
  const view = viewParam === 'analytics' ? 'analytics' : 'list';
  const [group, setGroup] = useUrlState('group', 'month', { replace: true });

  const showLists = view === 'list';
  const { data: lineData, loading: loadingLines, error: lineError, refetch: refetchLines } = useFetch(showLists ? '/budget/lines' : null, filterParams);
  const { data: expenseData, loading: loadingExpenses, error: expenseError, refetch: refetchExpenses } = useFetch(showLists ? '/budget/expenditures' : null, filterParams);
  const analytics = useFetch('/budget/analytics', { ...filterParams, group });
  const { data: proposalOptions } = useFetch('/proposals/filter-options');
  const { data: budgetOptions } = useFetch('/budget/filter-options');
  const { data: proposalData } = useFetch('/proposals?per_page=200');
  const proposals = proposalData?.data || [];
  const exporter = useExport(budgetApi.exportBlob, 'evsu-expenditures');

  const lines = lineData?.data || [];
  const expenditures = expenseData?.data || [];

  // Table footers total the rows shown, so they follow the filters too.
  const totalAllocated = lines.reduce((sum, l) => sum + Number(l.allocated_amount || 0), 0);
  const totalApproved = expenditures
    .filter(x => x.approval_status === 'approved')
    .reduce((sum, x) => sum + Number(x.amount || 0), 0);

  const refetchAll = () => { refetchLines(); refetchExpenses(); analytics.refetch(); };

  const fields = [
    { key: 'search', type: 'search', placeholder: 'Search description, voucher no., category or proposal…' },
    { key: 'category', type: 'multi', label: 'Category', options: toOptions(budgetOptions?.category) },
    { key: 'approval_status', type: 'multi', label: 'Status', options: Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })) },
    { type: 'dateRange', label: 'Expense date', from: 'date_from', to: 'date_to' },
    { key: 'campus', type: 'multi', label: 'Campus', options: toOptions(proposalOptions?.campus) },
    { key: 'college', type: 'multi', label: 'College / School', options: toOptions(proposalOptions?.college) },
    { key: 'cycle_year', type: 'select', label: 'Year', allLabel: 'All Years', options: toOptions(proposalOptions?.cycle_year) },
    { type: 'range', label: 'Amount', min: 'amount_min', max: 'amount_max', prefix: '₱' },
  ];

  const filterKeyOf = (field) => BREAKDOWNS.find(b => b.key === field)?.filterKey || field;
  const handleSelect = (field, value) => filters.toggle(filterKeyOf(field), value);
  const selected = Object.fromEntries(BREAKDOWNS.map(b => [b.key, values[filterKeyOf(b.key)] || []]));

  const updLine = (k) => (e) => setLineForm(f => ({ ...f, [k]: e.target.value }));
  const updExpense = (k) => (e) => setExpenseForm(f => ({ ...f, [k]: e.target.value }));

  const handleCreateLine = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await budgetApi.createLine(lineForm);
      setFlash({ type: 'success', msg: 'Budget line created.' });
      setShowLineForm(false);
      setLineForm(emptyLineForm);
      refetchAll();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save budget line.' });
    } finally { setSaving(false); }
  };

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await budgetApi.createExpenditure(expenseForm);
      setFlash({ type: 'success', msg: 'Expenditure recorded — pending approval.' });
      setShowExpenseForm(false);
      setExpenseForm(emptyExpenseForm);
      refetchAll();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to record expenditure.' });
    } finally { setSaving(false); }
  };

  const handleApproval = async (expenditure, decision) => {
    try {
      await budgetApi.decideExpenditure(expenditure.id, decision);
      setFlash({ type: 'success', msg: `Expenditure ${decision}.` });
      refetchAll();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update expenditure.' });
    }
  };

  const loading = loadingLines || loadingExpenses;
  const error = lineError || expenseError || exporter.error;

  const STATUS_STYLE = {
    pending:  { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
    approved: { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Budget &amp; Fund Utilization</h1>
          <p className="content__subtitle">Track budget allocation and expenditures per proposal.</p>
        </div>
        <div className="content__actions" style={{ display: 'flex', gap: 'var(--space-2)' }}>
          {canManage && (
            <button className="btn btn--ghost" onClick={() => setShowLineForm(s => !s)}>
              <i className={`fas ${showLineForm ? 'fa-times' : 'fa-plus'}`} /> Allocation
            </button>
          )}
          <button className="btn btn--primary" onClick={() => setShowExpenseForm(s => !s)}>
            <i className={`fas ${showExpenseForm ? 'fa-times' : 'fa-plus'}`} /> Expenditure
          </button>
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {showLineForm && canManage && (
        <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>
            <i className="fas fa-wallet" style={{ color: 'var(--color-primary)', marginRight: 'var(--space-2)' }} />
            New Budget Allocation
          </h3>
          <form onSubmit={handleCreateLine}>
            <div className="form-group">
              <label className="form-label">Proposal <span className="required">*</span></label>
              <select className="form-select" value={lineForm.proposal_id} onChange={updLine('proposal_id')} required>
                <option value="">— Select a proposal —</option>
                {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Category <span className="required">*</span></label>
                <input className="form-input" value={lineForm.category} onChange={updLine('category')} required
                       placeholder="e.g. Personnel Services (PS), MOOE, Capital Outlay (CO)" />
                <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  {['Personnel Services (PS)', 'MOOE', 'Capital Outlay (CO)'].map(cat => (
                    <button
                      key={cat}
                      type="button"
                      className="btn btn--sm btn--ghost"
                      style={{ padding: '2px 8px', fontSize: '0.72rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}
                      onClick={() => setLineForm(f => ({ ...f, category: cat }))}
                    >
                      + {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Allocated Amount <span className="required">*</span></label>
                <input type="number" step="any" className="form-input" value={lineForm.allocated_amount} onChange={updLine('allocated_amount')} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <textarea className="form-input form-textarea" rows={2} value={lineForm.notes} onChange={updLine('notes')} />
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Allocation</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowLineForm(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {showExpenseForm && (
        <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>
            <i className="fas fa-receipt" style={{ color: 'var(--color-primary)', marginRight: 'var(--space-2)' }} />
            New Expenditure
          </h3>
          <form onSubmit={handleCreateExpense}>
            <div className="form-group">
              <label className="form-label">Proposal <span className="required">*</span></label>
              <select className="form-select" value={expenseForm.proposal_id} onChange={updExpense('proposal_id')} required>
                <option value="">— Select a proposal —</option>
                {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Amount <span className="required">*</span></label>
                <input type="number" step="any" className="form-input" value={expenseForm.amount} onChange={updExpense('amount')} required />
              </div>
              <div className="form-group">
                <label className="form-label">Expense Date <span className="required">*</span></label>
                <input type="date" className="form-input" value={expenseForm.expense_date} onChange={updExpense('expense_date')} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Description <span className="required">*</span></label>
              <input className="form-input" value={expenseForm.description} onChange={updExpense('description')} required
                     placeholder="e.g. Field supplies for data collection" />
            </div>
            <div className="form-group">
              <label className="form-label">Voucher / Receipt No. <span className="required">*</span></label>
              <input className="form-input" value={expenseForm.reference_no} onChange={updExpense('reference_no')} required
                     maxLength={100} placeholder="e.g. DV-2026-0451 or OR-88213" />
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4 }}>
                The disbursement voucher, official receipt, or purchase order this expense is supported by.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Expenditure</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowExpenseForm(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      <ListViewBar
        view={view}
        onViewChange={setView}
        formats={['csv']}
        exporting={exporter.exporting}
        onExport={format => exporter.run(format, filterParams)}
      />

      <FilterBar fields={fields} filters={filters} primaryCount={4} />

      {view === 'analytics' ? (
        <AnalyticsPanel
          data={analytics.data}
          loading={analytics.loading}
          error={analytics.error}
          breakdowns={BREAKDOWNS}
          selected={selected}
          onSelect={handleSelect}
          onGroupChange={setGroup}
          trendTitle="Spending"
          trendHint="Expenditures by expense date. Expense-date and status filters narrow spending, not allocation."
          trendMetric="sum"
        />
      ) : (
      <>
      <AnalyticsPanel data={analytics.data} loading={analytics.loading} error={analytics.error} kpisOnly />

      {loading && <ProgressSkeleton />}
      {error && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (
        <>
          <h3 style={{ marginBottom: 'var(--space-3)', color: 'var(--text-primary)' }}>Allocations</h3>
          <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 'var(--space-6)' }}>
            {lines.length === 0 ? (
              <div className="empty-state">
                <i className="fas fa-wallet empty-state__icon" />
                <h3 className="empty-state__title">No budget allocations yet</h3>
                <p className="empty-state__body">{canManage ? 'Click "Allocation" above to add one.' : 'Allocations are added by admin/coordinator.'}</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="table" style={{ minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                      <th>Category</th>
                      <th>Proposal</th>
                      <th>Notes</th>
                      <th style={{ paddingRight: 24, textAlign: 'right' }}>Allocated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l, i) => (
                      <tr key={l.id}>
                        <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
                        <td style={{ fontWeight: 600 }}>{l.category}</td>
                        <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{l.proposal_title}</td>
                        <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{l.notes || '—'}</td>
                        <td style={{ paddingRight: 24, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {peso(l.allocated_amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={4} style={{ paddingLeft: 24, fontWeight: 600, color: 'var(--text-muted)' }}>Total allocated</td>
                      <td style={{ paddingRight: 24, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {peso(totalAllocated)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          <h3 style={{ marginBottom: 'var(--space-3)', color: 'var(--text-primary)' }}>Expenditures</h3>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {expenditures.length === 0 ? (
              <div className="empty-state">
                <i className="fas fa-receipt empty-state__icon" />
                <h3 className="empty-state__title">No expenditures yet</h3>
                <p className="empty-state__body">Click "Expenditure" above to log your first expense.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="table" style={{ minWidth: 980 }}>
                  <thead>
                    <tr>
                      <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                      <th>Description</th>
                      <th>Voucher / Receipt</th>
                      <th>Proposal</th>
                      <th>Expense Date</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Amount</th>
                      <th style={{ paddingRight: 24 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenditures.map((x, i) => {
                      const style = STATUS_STYLE[x.approval_status] || STATUS_STYLE.pending;
                      return (
                        <tr key={x.id}>
                          <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
                          <td style={{ fontWeight: 600 }}>{x.description}</td>
                          <td style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 'var(--text-sm)', color: x.reference_no ? 'var(--text-secondary)' : 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                            {x.reference_no || '—'}
                          </td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{x.proposal_title}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>{formatDate(x.expense_date)}</td>
                          <td>
                            <span style={{
                              background: style.bg, color: style.color,
                              padding: '3px 10px', borderRadius: 999,
                              fontSize: 'var(--text-xs)', fontWeight: 600, textTransform: 'capitalize', whiteSpace: 'nowrap',
                            }}>
                              {x.approval_status}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{peso(x.amount)}</td>
                          <td style={{ paddingRight: 24 }}>
                            {canManage && x.approval_status === 'pending' ? (
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button className="btn btn--success btn--icon btn--sm" title="Approve" onClick={() => handleApproval(x, 'approved')}>
                                  <i className="fas fa-check" />
                                </button>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={6} style={{ paddingLeft: 24, fontWeight: 600, color: 'var(--text-muted)' }}>Total approved</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{peso(totalApproved)}</td>
                      <td style={{ paddingRight: 24 }} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
      </>
      )}
    </div>
  );
}
