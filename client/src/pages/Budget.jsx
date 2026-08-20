import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import api from '../api/axios.js';
import { formatDate } from '../utils/helpers.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';

const emptyLineForm = { proposal_id: '', category: '', allocated_amount: '', notes: '' };
const emptyExpenseForm = { proposal_id: '', budget_line_id: '', amount: '', expense_date: '', description: '' };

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

  const updLine = (k) => (e) => setLineForm(f => ({ ...f, [k]: e.target.value }));
  const updExpense = (k) => (e) => setExpenseForm(f => ({ ...f, [k]: e.target.value }));

  const handleCreateLine = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/budget/lines', lineForm);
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
      await api.post('/budget/expenditures', expenseForm);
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
      await api.patch(`/budget/expenditures/${expenditure.id}/approve`, { decision });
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
    rejected: { bg: 'var(--color-danger-light)',  color: 'var(--color-danger)' },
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
                       placeholder="e.g. Personnel, Supplies, Travel" />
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
          <h3 style={{ marginBottom: 'var(--space-3)', color: 'var(--text-primary)' }}>Allocations</h3>
          {lines.length === 0 ? (
            <div className="card" style={{ marginBottom: 'var(--space-6)' }}>
              <div className="empty-state">
                <i className="fas fa-wallet empty-state__icon" />
                <h3 className="empty-state__title">No budget allocations yet</h3>
                <p className="empty-state__body">{canManage ? 'Click "Allocation" above to add one.' : 'Allocations are added by admin/coordinator.'}</p>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginBottom: 'var(--space-6)' }}>
              {lines.map(l => (
                <div key={l.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{l.category}</div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>{l.proposal_title}</div>
                  </div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{peso(l.allocated_amount)}</div>
                </div>
              ))}
            </div>
          )}

          <h3 style={{ marginBottom: 'var(--space-3)', color: 'var(--text-primary)' }}>Expenditures</h3>
          {expenditures.length === 0 ? (
            <div className="card">
              <div className="empty-state">
                <i className="fas fa-receipt empty-state__icon" />
                <h3 className="empty-state__title">No expenditures yet</h3>
                <p className="empty-state__body">Click "Expenditure" above to log your first expense.</p>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {expenditures.map(x => {
                const style = STATUS_STYLE[x.approval_status] || STATUS_STYLE.pending;
                return (
                  <div key={x.id} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{x.description}</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                        {x.proposal_title} · {formatDate(x.expense_date)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                      <span style={{
                        background: style.bg, color: style.color,
                        padding: '3px 10px', borderRadius: 999,
                        fontSize: 'var(--text-xs)', fontWeight: 600, textTransform: 'capitalize',
                      }}>
                        {x.approval_status}
                      </span>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', minWidth: 100, textAlign: 'right' }}>{peso(x.amount)}</div>
                      {canManage && x.approval_status === 'pending' && (
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                          <button className="btn btn--success btn--sm" onClick={() => handleApproval(x, 'approved')}>
                            <i className="fas fa-check" />
                          </button>
                          <button className="btn btn--danger btn--sm" onClick={() => handleApproval(x, 'rejected')}>
                            <i className="fas fa-times" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
