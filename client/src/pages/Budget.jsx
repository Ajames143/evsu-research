import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { budgetApi } from '../api/budgetApi';
import { formatDate, rowNumber } from '../utils/helpers.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';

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

  const { data: lineData, loading: loadingLines, error: lineError, refetch: refetchLines } = useFetch('/budget/lines');
  const { data: expenseData, loading: loadingExpenses, error: expenseError, refetch: refetchExpenses } = useFetch('/budget/expenditures');
  const { data: proposalData } = useFetch('/proposals?per_page=200');
  const proposals = proposalData?.data || [];

  const lines = lineData?.data || [];
  const expenditures = expenseData?.data || [];

  // Table footers: allocated covers every line; spend counts only approved claims.
  const totalAllocated = lines.reduce((sum, l) => sum + Number(l.allocated_amount || 0), 0);
  const totalApproved = expenditures
    .filter(x => x.approval_status === 'approved')
    .reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const totalPending = expenditures
    .filter(x => x.approval_status === 'pending')
    .reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const remainingBudget = Math.max(0, totalAllocated - totalApproved);
  const burPercent = totalAllocated > 0 ? Math.min(100, Math.round((totalApproved / totalAllocated) * 100)) : 0;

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
      refetchLines();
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
      refetchExpenses();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to record expenditure.' });
    } finally { setSaving(false); }
  };

  const handleApproval = async (expenditure, decision) => {
    try {
      await budgetApi.decideExpenditure(expenditure.id, decision);
      setFlash({ type: 'success', msg: `Expenditure ${decision}.` });
      refetchExpenses();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update expenditure.' });
    }
  };

  const loading = loadingLines || loadingExpenses;
  const error = lineError || expenseError;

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

      {loading && <ProgressSkeleton />}
      {error && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (
        <>
          {/* ── Budget Utilization Rate (BUR) Overview Card ── */}
          <div className="card" style={{ padding: 'var(--space-5) var(--space-6)', marginBottom: 'var(--space-6)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 'var(--space-4)' }}>
              <div>
                <h3 className="card__title" style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                  Financial Execution &amp; Budget Utilization
                </h3>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
                  Live tracking of institutional research grant disbursements against approved allocations.
                </div>
              </div>

              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 12px',
                  borderRadius: 9999,
                  background: burPercent >= 90 ? 'var(--color-warning-light)' : 'rgba(16, 185, 129, 0.1)',
                  color: burPercent >= 90 ? 'var(--color-warning)' : 'var(--color-success)',
                  fontWeight: 600,
                  fontSize: 'var(--text-xs)',
                }}
              >
                <i className={`fas ${burPercent >= 90 ? 'fa-triangle-exclamation' : 'fa-chart-pie'}`} />
                {burPercent}% Utilization Rate
              </span>
            </div>

            {/* KPI Summary Tiles */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: 'var(--space-4)',
                marginBottom: 'var(--space-5)',
              }}
            >
              <div style={{ background: 'var(--bg-secondary)', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>Total Allocation</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>{peso(totalAllocated)}</div>
              </div>

              <div style={{ background: 'var(--bg-secondary)', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>Disbursed (Approved)</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-success)', marginTop: 2 }}>{peso(totalApproved)}</div>
              </div>

              <div style={{ background: 'var(--bg-secondary)', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>Pending Claims</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: totalPending > 0 ? 'var(--color-warning)' : 'var(--text-muted)', marginTop: 2 }}>{peso(totalPending)}</div>
              </div>

              <div style={{ background: 'var(--bg-secondary)', padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>Remaining Balance</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}>{peso(remainingBudget)}</div>
              </div>
            </div>

            {/* Visual BUR Progress Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 'var(--text-xs)', fontWeight: 600 }}>
              <span style={{ color: 'var(--text-secondary)' }}>Budget Utilization Rate (BUR)</span>
              <span style={{ color: burPercent >= 90 ? 'var(--color-warning)' : 'var(--color-success)' }}>
                {peso(totalApproved)} of {peso(totalAllocated)} ({burPercent}%)
              </span>
            </div>
            <div
              style={{
                width: '100%',
                height: 10,
                background: 'rgba(0,0,0,0.06)',
                borderRadius: 5,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${burPercent}%`,
                  height: '100%',
                  background: burPercent >= 90 ? 'var(--color-warning)' : 'var(--color-primary)',
                  borderRadius: 5,
                  transition: 'width 0.5s ease-in-out',
                }}
              />
            </div>
          </div>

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
    </div>
  );
}
