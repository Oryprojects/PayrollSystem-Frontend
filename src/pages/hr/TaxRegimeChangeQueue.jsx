import NoteField from '../../components/common/NoteField';
import { wrapText } from '../../utils/textLimits';
import { useState, useEffect, useCallback } from 'react';
import { motion as Motion } from 'framer-motion';
import { Repeat } from 'lucide-react';
import api from '../../services/api';
import { toast } from 'sonner';
import { formatDateTimeIST } from '../../utils/dateTime';

const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  text: 'var(--color-ink)', muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const STATUS_TABS = ['PENDING', 'APPROVED', 'REJECTED', 'all'];
const STATUS_COLORS = {
  PENDING: { bg: C.amberL, text: 'var(--color-warning-text)' },
  APPROVED: { bg: C.greenL, text: C.green },
  REJECTED: { bg: C.redL, text: C.red },
  CANCELLED: { bg: '#EEF1F6', text: C.muted },
};

const regimeWord = (r) => (r === 'OLD_REGIME' ? 'Old Regime' : 'New Regime');
const fmtDate = (d) => formatDateTimeIST(d) || '—';   // IST with the zone written out, never the device zone (HR-TAX-001)

// "Approved by hr.priya on 05 Oct 2026, 06:10 pm IST" - the decision's actor and moment (HR-TAX-002), '' while pending.
const STATUS_WORD = { APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled by the employee' };
const decisionLine = (r) => {
  if (!r || r.status === 'PENDING') return '';
  const when = r.reviewedAt || (r.status === 'CANCELLED' ? r.updatedAt : null);
  return `${STATUS_WORD[r.status] || r.status}${r.reviewedBy ? ` by ${r.reviewedBy}` : ''}${when ? ` on ${fmtDate(when)}` : ''}`;
};

export default function TaxRegimeChangeQueue() {
  const [reqs, setReqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [active, setActive] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/hr/regime-change-requests', { params: { status: statusFilter } });
      setReqs(Array.isArray(data?.data) ? data.data : []);
    } catch {
      setReqs([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const openReq = (r) => { setActive(r); setNote(''); };

  const decide = async (decision) => {
    if (!active) return;
    if (decision === 'reject' && !note.trim()) {
      toast.error('A rejection reason is required.');
      return;
    }
    setBusy(true);
    try {
      const body = decision === 'approve' ? { note: note.trim() || undefined } : { reason: note.trim() };
      await api.post(`/hr/regime-change-requests/${active.id}/${decision}`, body);
      toast.success(decision === 'approve' ? 'Regime change approved.' : 'Regime change rejected.');
      setActive(null);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not record the decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ marginBottom: 20 }}
      >
        <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>Tax Regime Change Requests</h1>
        <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>
          Review employee-requested tax regime switches — requests can be filed and approved at any time of the year
        </p>
      </Motion.div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {STATUS_TABS.map((s) => (
          <button key={s} onClick={() => setStatusFilter(s)}
            style={{
              padding: '7px 16px', borderRadius: 20, border: '1px solid',
              borderColor: statusFilter === s ? C.text : C.border,
              background: statusFilter === s ? C.text : C.white,
              color: statusFilter === s ? '#fff' : C.muted,
              fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
            }}>
            {s === 'all' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ color: C.muted }}>Loading…</div>
      ) : reqs.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '72px 24px', background: C.white, borderRadius: 16, border: `1px solid ${C.border}` }}>
          <Repeat size={40} style={{ color: 'var(--color-hairline)', marginBottom: 16 }} />
          <h3 style={{ color: C.text, margin: '0 0 8px' }}>Nothing here</h3>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {reqs.map((r) => {
            const c = STATUS_COLORS[r.status] || STATUS_COLORS.PENDING;
            return (
              <div key={r.id} onClick={() => openReq(r)}
                style={{
                  background: C.white, border: `1px solid ${C.border}`, borderRadius: 12,
                  padding: '14px 18px', cursor: 'pointer', display: 'flex',
                  justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                }}>
                <div>
                  <div style={{ fontWeight: 600, color: C.text }}>
                    {r.employeeName} ({r.employeeId}) — {regimeWord(r.currentRegime)} → {regimeWord(r.requestedRegime)}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: C.faint, marginTop: 2 }}>
                    {r.department ? `${r.department} · ` : ''}Requested {fmtDate(r.createdAt)}
                  </div>
                  {r.status !== 'PENDING' && decisionLine(r) && (
                    <div data-testid="decision-line" style={{ fontSize: '0.78rem', color: C.faint, marginTop: 2 }}>
                      {decisionLine(r)}
                    </div>
                  )}
                </div>
                <span style={{ background: c.bg, color: c.text, padding: '4px 12px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700 }}>
                  {r.status}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {active && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex',
                      alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 480,
                        maxHeight: '85vh', overflowY: 'auto', overflowX: 'hidden', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                  {active.employeeName} ({active.employeeId})
                </h3>
                <div style={{ fontSize: '0.78rem', color: C.faint, marginTop: 4 }}>
                  {active.department ? `${active.department} · ` : ''}Requested {fmtDate(active.createdAt)}
                </div>
              </div>
              <button onClick={() => setActive(null)}
                style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.2rem', color: C.muted }}>×</button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, padding: '10px 12px', background: C.bg, borderRadius: 8, fontSize: '0.87rem', fontWeight: 700, color: C.text }}>
              {regimeWord(active.currentRegime)} <Repeat size={13} style={{ color: C.muted }} /> {regimeWord(active.requestedRegime)}
            </div>

            {active.reason && (
              <div style={{ marginBottom: 14, padding: '10px 12px', background: C.bg, borderRadius: 8, fontSize: '0.83rem', color: C.text, ...wrapText }}>
                <b>Employee's reason:</b> {active.reason}
              </div>
            )}

            {active.status === 'PENDING' ? (
              <>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: C.text, marginBottom: 4 }}>
                  Note or rejection reason
                </label>
                <NoteField value={note} onChange={setNote} aria-label="Note or rejection reason"
                  placeholder="Optional when approving; required when rejecting"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
                           border: `1px solid ${C.border}`, fontSize: '0.87rem', resize: 'vertical',
                           fontFamily: 'inherit', outline: 'none' }} />
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button onClick={() => decide('reject')} disabled={busy || !note.trim()}
                    style={{ padding: '9px 18px', borderRadius: 8, border: `1px solid ${C.red}`, background: '#fff',
                             color: C.red, fontWeight: 700, fontSize: '0.83rem',
                             cursor: (busy || !note.trim()) ? 'not-allowed' : 'pointer', opacity: (busy || !note.trim()) ? 0.6 : 1 }}>
                    Reject
                  </button>
                  <button onClick={() => decide('approve')} disabled={busy}
                    style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: C.green, color: '#fff',
                             fontWeight: 700, fontSize: '0.83rem', cursor: busy ? 'wait' : 'pointer' }}>
                    Approve
                  </button>
                </div>
              </>
            ) : (
              <div style={{ fontSize: '0.83rem', color: C.muted }}>
                {decisionLine(active)}.
                {active.reviewNote ? <div style={{ marginTop: 6, ...wrapText }}>"{active.reviewNote}"</div> : null}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
