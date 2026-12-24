import { formatCalendarDate, formatDateTimeIST } from '../../../../utils/dateTime';
import NoteField from '../../../../components/common/NoteField';
import { wrapText } from '../../../../utils/textLimits';
import { useState, useEffect } from 'react';
import { Layers, RefreshCw, AlertCircle, Pencil, Check, X, Send, Clock, Ban } from 'lucide-react';
import { toast } from 'sonner';
import styles from '../../Settings.module.css';
import api from '../../../../services/api';

// CLAUDE.md §6.1: Basic 40 / HRA 20 / Conveyance 11.25 / Medical 6.25 / Special 22.5
// is a fixed split, not admin-configurable. A 2026-07-29 edit here drifted CONV/
// MEDICAL/SPECIAL off-spec and was live through a PAID payroll run before being
// caught 2026-08-11 — these five are locked (backend enforces it too) so it can't
// happen again silently.
const FIXED_SPLIT_CODES = new Set(['BASIC', 'HRA', 'CONV', 'MEDICAL', 'SPECIAL']);

const Card = ({ icon: Icon, title, desc, children }) => (
  <div className={styles.card}>
    <div className={styles.cardHeader}>
      <div className={styles.cardIcon}><Icon size={18} /></div>
      <div>
        <p className={styles.cardTitle}>{title}</p>
        <p className={styles.cardDesc}>{desc}</p>
      </div>
    </div>
    <div className={styles.cardBody}>{children}</div>
  </div>
);

export default function SalaryStructureTab({ readOnly, payCycle }) {
  const [components, setComponents] = useState([]);
  const [ptSlabs,    setPtSlabs]    = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState(null);
  const [saving,     setSaving]     = useState(null);
  const [editingId,   setEditingId]   = useState(null);
  const [editValue,   setEditValue]   = useState('');
  const [confirmData, setConfirmData] = useState(null); // { component, newPct, effectiveFrom }

  // ── Change requests (fixed-split components — see FIXED_SPLIT_CODES) ──────
  const [requests,      setRequests]      = useState([]);
  const [requestModal,  setRequestModal]  = useState(null); // { component }
  const [requestPct,    setRequestPct]    = useState('');
  const [requestReason, setRequestReason] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  const getNextCycleStart = () => {
    // the server knows the chosen pay cycle; the 21st below is the default one
    if (payCycle?.nextCycleStart) return payCycle.nextCycleStart;
    const today = new Date();
    const day   = today.getDate();
    let cycleStart;
    if (day < 21) {
      // Before 21st — next cycle starts this month's 21st
      cycleStart = new Date(today.getFullYear(), today.getMonth(), 21);
    } else {
      // On or after 21st — next cycle starts next month's 21st
      cycleStart = new Date(today.getFullYear(), today.getMonth() + 1, 21);
    }
    return cycleStart.toISOString().split('T')[0]; // YYYY-MM-DD
  };

  const formatDate = (dateStr) => {
    return formatCalendarDate(dateStr, { day: 'numeric', month: 'long', year: 'numeric' }) || dateStr;
  };

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cRes, pRes] = await Promise.all([
        api.get('/settings/salary-components'),
        api.get('/settings/pt-slabs'),
      ]);
      const cData = cRes.data;
      const pData = pRes.data;
      setComponents(Array.isArray(cData) ? cData : (cData.value ?? []));
      setPtSlabs(Array.isArray(pData)    ? pData : (pData.value ?? []));
    } catch {
      setError('Failed to load salary structure. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  const fetchRequests = async () => {
    try {
      const res = await api.get('/settings/salary-structure-requests', { params: { status: 'all' } });
      const list = res.data?.data ?? res.data ?? [];
      setRequests(Array.isArray(list) ? list : []);
    } catch {
      setRequests([]);
    }
  };

  useEffect(() => { fetchAll(); fetchRequests(); }, []);

  const pendingRequestFor = (code) => requests.find(r => r.componentCode === code && r.status === 'PENDING');

  const openRequestModal = (c) => {
    setRequestModal({ component: c });
    setRequestPct(String(c.percentage ?? ''));
    setRequestReason('');
  };

  const submitRequest = async () => {
    const pct = parseFloat(requestPct);
    if (isNaN(pct) || pct <= 0 || pct > 100) {
      toast.error('Percentage must be between 0.01 and 100.');
      return;
    }
    if (!requestReason.trim()) {
      toast.error('A reason is required to request this change.');
      return;
    }
    setSubmittingReq(true);
    try {
      await api.post('/settings/salary-structure-requests', {
        componentCode: requestModal.component.code,
        requestedPercentage: pct,
        reason: requestReason.trim(),
      });
      toast.success('Change request submitted — a second Admin needs to approve it.');
      setRequestModal(null);
      fetchRequests();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit request.');
    } finally { setSubmittingReq(false); }
  };

  const cancelRequest = async (id) => {
    try {
      await api.post(`/settings/salary-structure-requests/${id}/cancel`);
      toast.success('Request cancelled.');
      fetchRequests();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to cancel request.');
    }
  };

  const handleToggle = async (id, code, isStatutory) => {
    if (readOnly) return;
    if (isStatutory) { toast.error(`${code} is statutory and cannot be toggled.`); return; }
    setSaving(id);
    try {
      await api.post(`/settings/salary-components/${id}/toggle`);
      setComponents(prev => prev.map(c => c.id === id ? { ...c, active: !c.active } : c));
      toast.success(`${code} toggled successfully.`);
    } catch {
      toast.error(`Failed to toggle ${code}.`);
    } finally { setSaving(null); }
  };

  const startEdit = (c) => {
    if (readOnly || FIXED_SPLIT_CODES.has(c.code)) return;
    setEditingId(c.id);
    setEditValue(String(c.percentage ?? ''));
  };

  const cancelEdit = () => { setEditingId(null); setEditValue(''); };

  /** Sum of active EARNING percentages if this component changed to newPct. */
  const projectedEarningsTotal = (changedId, newPct) =>
    components
      .filter(c => c.componentType === 'EARNING' && c.active)
      .reduce((sum, c) => sum + (c.id === changedId ? newPct : Number(c.percentage) || 0), 0);

  const saveEdit = (c) => {
    const pct = parseFloat(editValue);
    if (isNaN(pct) || pct <= 0 || pct > 100) {
      toast.error('Percentage must be between 0.01 and 100.');
      return;
    }
    // Confirmation modal carries the effective date AND the projected earnings total
    setConfirmData({ component: c, newPct: pct, effectiveFrom: getNextCycleStart() });
  };

  const confirmSave = async () => {
    const { component: c, newPct, effectiveFrom } = confirmData;
    setConfirmData(null);
    setSaving(c.id);
    try {
      const payload = { ...c, percentage: newPct, effectiveFrom };
      await api.put(`/settings/salary-components/${c.id}`, payload);
      // Re-fetch rather than patch just the edited row in local state: the backend
      // may have silently auto-balanced a SECOND component (Special Allowance, to
      // keep active earnings at 100% — QA bug SET-010) whose new value the PUT
      // response never carries, since it only ever returns the row that was
      // directly edited. A plain GET (not fetchAll(), which flips `loading` and
      // blanks the whole tab) picks up every row the backend actually changed.
      const cRes = await api.get('/settings/salary-components');
      const cData = cRes.data;
      setComponents(Array.isArray(cData) ? cData : (cData.value ?? []));
      setEditingId(null);
      toast.success(`${c.code} updated to ${newPct}% from ${formatDate(effectiveFrom)}.`);
    } catch (err) {
      toast.error(err?.response?.data?.error || `Failed to update ${c.code}.`);
    } finally { setSaving(null); }
  };

  const earnings   = components.filter(c => c.componentType === 'EARNING');
  const deductions = components.filter(c => c.componentType === 'DEDUCTION');

  if (loading) return (
    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-ink-muted)' }}>
      Loading salary structure...
    </div>
  );

  if (error) return (
    <div className={styles.infoAlert} style={{ margin: '24px 0' }}>
      <AlertCircle size={15} style={{ flexShrink: 0 }} />
      <p>{error}</p>
    </div>
  );

  const confirmTotal = confirmData
    ? projectedEarningsTotal(confirmData.component.id, confirmData.newPct)
    : 0;

  return (
    <>
      {/* ── Confirmation Modal ── */}
      {confirmData && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 10000,
          background: 'rgba(0,0,0,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: 'var(--color-surface)', borderRadius: 12, padding: '28px 32px',
            width: 440, boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
          }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600, color: 'var(--color-ink)' }}>
              Confirm Salary Component Change
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
              You are changing <strong>{confirmData.component.name}</strong> from{' '}
              <strong>{confirmData.component.percentage}%</strong> to{' '}
              <strong>{confirmData.newPct}%</strong>.
            </p>
            {confirmData.component.componentType === 'EARNING' && Math.abs(confirmTotal - 100) > 0.01 && (
              <div style={{
                background: 'var(--color-danger-light)', border: '1px solid var(--color-danger-border)',
                borderRadius: 8, padding: '12px 14px', marginBottom: 12,
                fontSize: 13, color: 'var(--color-danger-text)', lineHeight: 1.6,
              }}>
                Active earnings will total <strong>{confirmTotal.toFixed(2)}%</strong> of gross
                (expected 100%). Special Allowance balances the remainder during computation,
                but a drifting total usually means a misconfiguration — double-check before confirming.
              </div>
            )}
            <div style={{
              background: 'var(--color-warning-light)', border: '1px solid var(--color-warning-border)',
              borderRadius: 8, padding: '12px 14px', marginBottom: 20,
              fontSize: 13, color: 'var(--color-warning-text)', lineHeight: 1.6,
            }}>
              ⚠️ This change will take effect from{' '}
              <strong>{formatDate(confirmData.effectiveFrom)}</strong> (next payroll cycle).
              Current cycle payslips will not be affected.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setConfirmData(null)}
                style={{
                  padding: '8px 18px', borderRadius: 7, border: '1px solid var(--color-hairline)',
                  background: 'var(--color-surface)', fontSize: 13, cursor: 'pointer', color: 'var(--color-ink)',
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmSave}
                style={{
                  padding: '8px 18px', borderRadius: 7, border: 'none',
                  background: 'var(--color-primary)', color: '#fff', fontSize: 13,
                  fontWeight: 500, cursor: 'pointer',
                }}
              >
                Confirm Change
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Request Change Modal (fixed-split components) ── */}
      {requestModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 10000,
          background: 'rgba(0,0,0,0.45)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: 'var(--color-surface)', borderRadius: 12, padding: '28px 32px',
            width: 440, boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
          }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600, color: 'var(--color-ink)' }}>
              Request Change — {requestModal.component.name}
            </h3>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
              This component is part of the fixed 40/20/11.25/6.25/22.5 split (CLAUDE.md §6.1) and
              cannot be edited directly. A second Admin must review and approve this request before
              the percentage actually changes.
            </p>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink)', marginBottom: 4 }}>
              Requested Percentage
            </label>
            <input
              type="number" value={requestPct} min="0.01" max="100" step="0.01"
              onChange={e => setRequestPct(e.target.value)}
              style={{
                width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
                border: '1px solid var(--color-hairline)', fontSize: 13, marginBottom: 14,
              }}
            />
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-ink)', marginBottom: 4 }}>
              Reason (required)
            </label>
            <NoteField
              value={requestReason} onChange={setRequestReason} aria-label="Reason for the change"
              placeholder="Why is this change needed?"
              style={{
                width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
                border: '1px solid var(--color-hairline)', fontSize: 13, resize: 'vertical',
                fontFamily: 'inherit', marginBottom: 20,
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                onClick={() => setRequestModal(null)}
                style={{
                  padding: '8px 18px', borderRadius: 7, border: '1px solid var(--color-hairline)',
                  background: 'var(--color-surface)', fontSize: 13, cursor: 'pointer', color: 'var(--color-ink)',
                }}
              >
                Cancel
              </button>
              <button
                onClick={submitRequest}
                disabled={submittingReq}
                style={{
                  padding: '8px 18px', borderRadius: 7, border: 'none',
                  background: 'var(--color-primary)', color: '#fff', fontSize: 13,
                  fontWeight: 500, cursor: submittingReq ? 'wait' : 'pointer',
                }}
              >
                {submittingReq ? 'Submitting…' : 'Submit Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Earnings ── */}
      <Card icon={Layers} title="Earnings" desc="Gross salary breakdown — all values as % of CTC gross">
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Component</th>
              <th>Method</th>
              <th>Percentage</th>
              <th>Status</th>
              {!readOnly && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {earnings.map(c => (
              <tr key={c.id}>
                <td>
                  <strong>{c.name}</strong>
                  <br /><small style={{ color: 'var(--color-ink-muted)' }}>{c.code}</small>
                </td>
                <td>
                  <span className={`${styles.badge} ${styles.badgeBlue}`}>
                    {c.calcMethod.replace(/_/g, ' ')}
                  </span>
                </td>
                <td>
                  {editingId === c.id ? (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="number"
                        value={editValue}
                        min="0.01"
                        max="100"
                        step="0.01"
                        onChange={e => setEditValue(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') saveEdit(c); if (e.key === 'Escape') cancelEdit(); }}
                        autoFocus
                        style={{
                          width: 72, padding: '3px 6px', borderRadius: 6,
                          border: '1px solid var(--color-hairline)', fontSize: 13,
                        }}
                      />
                      <span style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>%</span>
                    </span>
                  ) : (
                    <span className={`${styles.badge} ${styles.badgeGreen}`}>{c.percentage}%</span>
                  )}
                </td>
                <td>
                  <span className={`${styles.badge} ${c.active ? styles.badgeGreen : styles.badgeAmber}`}>
                    {c.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                {!readOnly && (
                  <td>
                    {FIXED_SPLIT_CODES.has(c.code) ? (
                      pendingRequestFor(c.code) ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className={`${styles.badge} ${styles.badgeAmber}`}
                            title={`Requested ${pendingRequestFor(c.code).requestedPercentage}% — awaiting a second Admin's approval`}
                          >
                            <Clock size={11} />
                            Pending → {pendingRequestFor(c.code).requestedPercentage}%
                          </span>
                          <button
                            className={styles.btnSmall}
                            onClick={() => cancelRequest(pendingRequestFor(c.code).id)}
                            title="Cancel this request"
                            style={{
                              background: 'color-mix(in srgb, var(--color-brand-amber) 8%, transparent)',
                              borderColor: 'color-mix(in srgb, var(--color-brand-amber) 45%, transparent)',
                              color: '#b45309', padding: '6px 8px',
                            }}
                          >
                            <Ban size={13} />
                          </button>
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className={`${styles.badge} ${styles.badgePurple}`}
                            title="Fixed 40/20/11.25/6.25/22.5 split per CLAUDE.md §6.1 — not directly editable"
                          >
                            Fixed — locked
                          </span>
                          <button
                            className={styles.btnSmall}
                            onClick={() => openRequestModal(c)}
                            title="Request a change — a second Admin must approve it"
                            style={{
                              background: 'color-mix(in srgb, #a78bfa 8%, transparent)',
                              borderColor: 'color-mix(in srgb, #a78bfa 45%, transparent)',
                              color: '#7c3aed',
                            }}
                          >
                            <Send size={13} /> Request Change
                          </button>
                        </span>
                      )
                    ) : (
                      <span style={{ display: 'flex', gap: 6 }}>
                        {editingId === c.id ? (
                          <>
                            <button
                              className={styles.btnSmall}
                              disabled={saving === c.id}
                              onClick={() => saveEdit(c)}
                              title="Save"
                            >
                              {saving === c.id ? '...' : <><Check size={13} /> Save</>}
                            </button>
                            <button
                              className={styles.btnSmall}
                              onClick={cancelEdit}
                              title="Cancel"
                              style={{ background: 'transparent', border: '1px solid var(--color-hairline)', color: 'var(--color-ink-muted)' }}
                            >
                              <X size={13} /> Cancel
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              className={styles.btnSmall}
                              onClick={() => startEdit(c)}
                              title="Edit percentage"
                              style={{ background: 'transparent', border: '1px solid var(--color-hairline)', color: 'var(--color-ink-muted)' }}
                            >
                              <Pencil size={13} /> Edit
                            </button>
                            <button
                              className={styles.btnSmall}
                              disabled={saving === c.id || c.statutory}
                              onClick={() => handleToggle(c.id, c.code, c.statutory)}
                              title={c.statutory ? 'Statutory — cannot toggle' : ''}
                            >
                              {saving === c.id ? '...' : c.active ? 'Deactivate' : 'Activate'}
                            </button>
                          </>
                        )}
                      </span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {readOnly && (
          <p style={{ margin: '10px 2px 0', fontSize: 12, color: 'var(--color-ink-muted)' }}>
            Managed by Admin — percentages and activation are view-only for your role.
          </p>
        )}
      </Card>

      {/* ── Deductions ── */}
      <Card icon={Layers} title="Deductions" desc="Statutory and non-statutory deductions">
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Component</th>
              <th>Method</th>
              <th>Rate / Cap</th>
              <th>Statutory</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {deductions.map(c => (
              <tr key={c.id}>
                <td><strong>{c.name}</strong><br /><small style={{ color: 'var(--color-ink-muted)' }}>{c.code}</small></td>
                <td>
                  <span className={`${styles.badge} ${styles.badgeBlue}`}>
                    {c.calcMethod.replace(/_/g, ' ')}
                  </span>
                </td>
                <td>
                  {c.percentage ? `${c.percentage}%` : '—'}
                  {c.statutoryCap ? <><br /><small>Cap: ₹{c.statutoryCap}/mo</small></> : null}
                </td>
                <td>
                  <span className={`${styles.badge} ${c.statutory ? styles.badgePurple : styles.badgeAmber}`}>
                    {c.statutory ? 'Statutory' : 'Non-Statutory'}
                  </span>
                </td>
                <td>
                  <span className={`${styles.badge} ${c.active ? styles.badgeGreen : styles.badgeAmber}`}>
                    {c.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* ── PT Slabs ── */}
      <Card icon={Layers} title="Professional Tax Slabs — AP" desc="FY 2025-26 · Andhra Pradesh">
        <table className={styles.table}>
          <thead>
            <tr><th>Gross Salary Range</th><th>Monthly PT</th><th>Annual PT</th></tr>
          </thead>
          <tbody>
            {ptSlabs.map(s => (
              <tr key={s.id}>
                <td>
                  ₹{s.minSalary.toLocaleString('en-IN')}
                  {s.maxSalary ? ` – ₹${s.maxSalary.toLocaleString('en-IN')}` : ' and above'}
                </td>
                <td>
                  <span className={`${styles.badge} ${styles.badgeBlue}`}>₹{s.monthlyPt}</span>
                </td>
                <td>₹{(s.monthlyPt * 12).toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ marginTop: 12 }}>
          <button className={styles.btnSmall} onClick={fetchAll}>
            <RefreshCw size={13} style={{ marginRight: 4 }} /> Refresh
          </button>
        </div>
      </Card>

      {/* ── Change Requests (fixed-split components) ──
           Read-only here — decisions happen in the HR panel
           (Salary Structure Requests, /hr/salary-structure-requests). */}
      {!readOnly && requests.length > 0 && (
        <Card icon={Send} title="Salary Structure Change Requests"
          desc="Requests to change a fixed-split component — reviewed in the HR panel">
          {requests.some(r => r.status === 'PENDING') && (
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--color-ink-muted)' }}>
              Pending requests are reviewed by HR under <strong>Salary Structure Requests</strong> in the HR panel.
            </p>
          )}
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Component</th>
                <th>Change</th>
                <th>Reason</th>
                <th>Requested By</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => (
                <tr key={r.id}>
                  <td><strong>{r.componentName}</strong></td>
                  <td>
                    <span style={{ color: 'var(--color-danger)' }}>{r.currentPercentage}%</span>
                    {' → '}
                    <span style={{ color: 'var(--color-success)' }}>{r.requestedPercentage}%</span>
                  </td>
                  <td style={{ maxWidth: 220, ...wrapText }}>{r.reason}</td>
                  <td>{r.createdBy}</td>
                  <td>
                    <span className={`${styles.badge} ${
                      r.status === 'PENDING' ? styles.badgeAmber
                      : r.status === 'APPROVED' ? styles.badgeGreen
                      : r.status === 'REJECTED' ? styles.badgeRed
                      : styles.badgeAmber
                    }`}>
                      {r.status}
                    </span>
                    {r.reviewedBy && (
                      <div style={{ fontSize: 11, color: 'var(--color-ink-muted)', marginTop: 4 }}>
                        by {r.reviewedBy}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* ── Audit Trail ── */}
      <AuditTrail />
    </>
  );
}

function AuditTrail() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/settings/salary-components/history')
      .then(res => {
        const data = res.data;
        setHistory(Array.isArray(data) ? data : (data.value ?? []));
      })
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, []);

  const formatDate = (str) => {
    return formatDateTimeIST(str) || '—';   // a timestamp: IST, zone written out
  };

  const componentName = (id) => ({
    1: 'Basic Salary', 2: 'HRA', 3: 'Conveyance',
    4: 'Medical', 5: 'Special Allowance', 6: 'PF', 7: 'PT',
  }[id] ?? `Component ${id}`);

  if (loading) return null;
  if (history.length === 0) return null;

  return (
    <Card icon={Layers} title="Change History" desc="Last 10 salary structure modifications">
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Component</th>
            <th>Field</th>
            <th>From</th>
            <th>To</th>
            <th>Changed By</th>
            <th>Date & Time</th>
          </tr>
        </thead>
        <tbody>
          {history.map(h => (
            <tr key={h.id}>
              <td><strong>{componentName(h.componentId)}</strong></td>
              <td><span className={`${styles.badge} ${styles.badgeBlue}`}>{h.changedField}</span></td>
              <td style={{ color: 'var(--color-danger)' }}>{h.oldValue}</td>
              <td style={{ color: 'var(--color-success)' }}>{h.newValue}</td>
              <td>{h.changedBy}</td>
              <td style={{ color: 'var(--color-ink-muted)', fontSize: 12 }}>{formatDate(h.changedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
