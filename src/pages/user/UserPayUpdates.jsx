import { formatDateTimeIST } from '../../utils/dateTime';
import { useState, useEffect, useCallback } from 'react';
import { motion as Motion } from 'framer-motion';
import { TrendingUp, ArrowRight } from 'lucide-react';
import api from '../../services/api';
import { toast } from 'sonner';
import { formatINR } from '../../utils/formatINR';
import { percentUp } from '../../utils/compensation';

// ── Color tokens ─────────────────────────────────────────────────────────────
const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  text: 'var(--color-ink)', textMid: 'var(--color-ink-muted)',
  muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const fmt     = formatINR;
const fmtDate = (d) => formatDateTimeIST(d) || '—';   // when it was recorded: IST date AND time, zone written out

// ── What the filter offers ───────────────────────────────────────────────────
// A change to the salary (a raise, an edit HR made), a bonus or performance allowance, or arrears.
const GROUPS = [
  { key: 'ALL',     label: 'All updates' },
  { key: 'SALARY',  label: 'Salary changes' },
  { key: 'BONUS',   label: 'Bonuses & allowances' },
  { key: 'ARREARS', label: 'Arrears' },
];
const groupOf = (u) => (u.kind === 'ARREARS' ? 'ARREARS' : (u.kind === 'BONUS' || u.kind === 'PERFORMANCE_ALLOWANCE') ? 'BONUS' : 'SALARY');
const KIND_NAME = { BONUS: 'Bonus', PERFORMANCE_ALLOWANCE: 'Performance allowance', ARREARS: 'Arrears' };

// ── Animation helpers ────────────────────────────────────────────────────────
const stagger = { hidden: {}, visible: { transition: { staggerChildren: 0.08 } } };
const fadeUp  = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.36, ease: 'easeOut' } } };

// ── Skeleton ─────────────────────────────────────────────────────────────────
function Sk({ h = 80, r = 12 }) {
  return <div style={{ height: h, borderRadius: r, background: 'var(--color-hairline)', animation: 'sk 1.5s ease-in-out infinite alternate' }} />;
}

// ── A single old → new value pair ────────────────────────────────────────────
function ChangeRow({ label, oldValue, newValue }) {
  const oldN = Number(oldValue);
  const newN = Number(newValue);
  const up = Number.isFinite(oldN) && Number.isFinite(newN) && newN > oldN;
  const down = Number.isFinite(oldN) && Number.isFinite(newN) && newN < oldN;
  return (
    <div>
      <div style={{ fontSize: '0.75rem', color: C.muted, marginBottom: 3 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.92rem', fontWeight: 600, color: C.faint, textDecoration: 'line-through', textDecorationColor: C.border }}>
          {fmt(oldValue)}
        </span>
        <ArrowRight size={13} color={C.muted} />
        <span style={{ fontSize: '1.02rem', fontWeight: 800, color: up ? C.green : down ? C.red : C.text }}>
          {fmt(newValue)}
        </span>
      </div>
    </div>
  );
}

const card = { background: C.white, borderRadius: 16, padding: '22px 26px', border: `1px solid ${C.border}`, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' };

// ── A change to the salary: old → new ────────────────────────────────────────
function SalaryChange({ u }) {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div>
          {/* `title` is what the server decided the employee may read: for an approved raise it is "Salary increment",
              never the reason a manager gave HR. */}
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: C.text }}>{u.title || 'Salary Revision'}</h3>
          {u.payMonth && (
            <div data-testid="effective-month" style={{ fontSize: '0.85rem', fontWeight: 700, color: C.blue, marginTop: 4 }}>
              Applies from {u.payMonth} pay
            </div>
          )}
          <div style={{ fontSize: '0.77rem', color: C.faint, marginTop: 3 }}>
            Recorded {fmtDate(u.recordedAt)}{u.changedBy ? ` · by ${u.changedBy}` : ''}
          </div>
        </div>
        {u.kind === 'INCREMENT' && percentUp(u.oldAnnualCtc, u.newAnnualCtc) != null && (
          <span data-testid="increment-pct"
            style={{ background: C.greenL, color: C.green, padding: '4px 12px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 800 }}>
            +{percentUp(u.oldAnnualCtc, u.newAnnualCtc)}%
          </span>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '16px 24px' }}>
        <ChangeRow label="Monthly Salary" oldValue={u.oldSalary} newValue={u.newSalary} />
        <ChangeRow label="Annual CTC"     oldValue={u.oldAnnualCtc} newValue={u.newAnnualCtc} />
      </div>
    </>
  );
}

// ── A one-off amount added to a month's pay: bonus, performance allowance, arrears ──
function Payment({ u }) {
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: C.text }}>{u.title}</h3>
          <div data-testid="pay-state" style={{ fontSize: '0.85rem', fontWeight: 700, color: C.blue, marginTop: 4 }}>
            {u.state === 'IN_PAYROLL' ? `Included in ${u.payMonth} pay` : `Coming in ${u.payMonth} pay`}
          </div>
          {u.detail && <div data-testid="pay-detail" style={{ fontSize: '0.8rem', color: C.muted, marginTop: 3 }}>{u.detail}</div>}
          <div style={{ fontSize: '0.77rem', color: C.faint, marginTop: 3 }}>Recorded {fmtDate(u.recordedAt)}</div>
        </div>
        <span data-testid="payment-kind"
          style={{ background: C.blueL, color: C.blue, padding: '4px 12px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 800 }}>
          {KIND_NAME[u.kind] || 'Payment'}
        </span>
      </div>

      <div>
        <div style={{ fontSize: '0.75rem', color: C.muted, marginBottom: 3 }}>Amount</div>
        <span data-testid="payment-amount" style={{ fontSize: '1.02rem', fontWeight: 800, color: C.green }}>{fmt(u.amount)}</span>
      </div>
    </>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────
export default function UserPayUpdates() {
  const [updates, setUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [show, setShow]       = useState('ALL');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // EmployeeSalaryHistoryController wraps the list in ApiResponse — {success, data}.
      const { data } = await api.get('/employee/pay-updates');
      setUpdates(Array.isArray(data?.data) ? data.data : []);
    } catch {
      // A failed fetch must not silently render the same empty state as a genuinely empty history.
      toast.error('Could not load your pay updates. Please try again.');
      setUpdates([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const count = (key) => (key === 'ALL' ? updates.length : updates.filter((u) => groupOf(u) === key).length);
  const shown = show === 'ALL' ? updates : updates.filter((u) => groupOf(u) === show);

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Header ───────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>Pay Updates</h1>
          <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>Raises, bonuses, performance allowances and arrears added to your pay</p>
        </div>
        {!loading && updates.length > 0 && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', fontWeight: 600, color: C.textMid }}>
            Show
            <select value={show} onChange={(e) => setShow(e.target.value)} aria-label="Show"
              style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.text, fontSize: '0.86rem', cursor: 'pointer' }}>
              {GROUPS.map((g) => <option key={g.key} value={g.key}>{g.label} ({count(g.key)})</option>)}
            </select>
          </label>
        )}
      </Motion.div>

      {/* ── Content ──────────────────────────────────── */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {[1, 2, 3].map(i => <Sk key={i} h={140} r={16} />)}
        </div>
      ) : updates.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '72px 24px', background: C.white, borderRadius: 16, border: `1px solid ${C.border}` }}>
          <TrendingUp size={40} style={{ color: 'var(--color-hairline)', marginBottom: 16 }} />
          <h3 style={{ color: 'var(--color-ink)', margin: '0 0 8px' }}>No Pay Updates Yet</h3>
          <p style={{ color: C.faint, fontSize: '0.9rem', margin: 0 }}>A raise, bonus, performance allowance or arrears appears here on payslip day, with the payslip that pays it.</p>
        </div>
      ) : shown.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '56px 24px', background: C.white, borderRadius: 16, border: `1px solid ${C.border}` }}>
          <h3 style={{ color: 'var(--color-ink)', margin: '0 0 8px' }}>Nothing in {GROUPS.find((g) => g.key === show).label.toLowerCase()} yet</h3>
          <button type="button" onClick={() => setShow('ALL')}
            style={{ marginTop: 6, padding: '8px 16px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.blue, fontWeight: 700, cursor: 'pointer' }}>
            Show all updates
          </button>
        </div>
      ) : (
        <Motion.div key={show} variants={stagger} initial="hidden" animate="visible" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {shown.map(u => (
            <Motion.div key={u.id} variants={fadeUp} style={card} data-testid="pay-update">
              {groupOf(u) === 'SALARY' ? <SalaryChange u={u} /> : <Payment u={u} />}
            </Motion.div>
          ))}
        </Motion.div>
      )}

      <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
    </div>
  );
}
