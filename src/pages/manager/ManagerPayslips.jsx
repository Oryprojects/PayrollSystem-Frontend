import { formatCalendarDate } from '../../utils/dateTime';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Search, Eye, X,
  TrendingDown, Wallet, Receipt, AlertCircle,
} from 'lucide-react';
import api from '../../services/api';
import { formatINR, formatIN } from '../../utils/formatINR';

// ── Colors ────────────────────────────────────────────────────────────────────
const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)', blueB: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  violet: 'var(--color-primary)',
  text: 'var(--color-ink)', textMid: 'var(--color-ink-muted)',
  muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// Money on this page is always shown to the paisa. Whole-rupee rounding per row made the KPI (one rounding of the sum)
// differ from what the rows add up to (MGR-PAY-004).
const fmt   = (v) => formatINR(v, { paise: true });
// Exact total: add in paise (integers), not floating rupees.
const sumMoney = (rows, key) => rows.reduce((s, e) => s + Math.round((Number(e[key]) || 0) * 100), 0) / 100;
const fmtN  = formatIN;

// Paid Days is worked out by the server, the same way the payslip PDF prints it: the cycle's calendar days (weekends and
// holidays included; for a joiner, from the joining date) minus LOP days. `workingDays` is a Mon-Fri count, so it is not
// the base: 23 working days - 2 LOP would read 21 here while the PDF says 29.
const paidDaysOf = (ps) => {
  if (!ps || ps.paidDays == null) return '—';
  return Number.isInteger(ps.paidDays) ? ps.paidDays : ps.paidDays.toFixed(1);
};

// ── Line item (module-scope to avoid react-hooks/static-components) ────────────
const LineItem = ({ label, value, color }) => value > 0 ? (
  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${C.border}`, fontSize: '0.82rem' }}>
    <span style={{ color: C.muted }}>{label}</span>
    <span style={{ fontWeight: 600, color: color || C.text }}>{fmt(value)}</span>
  </div>
) : null;

const statusStyle = (s) => {
  if (s === 'Generated') return { bg: C.blueL,  txt: 'var(--color-primary-hover)' };
  if (s === 'Approved')  return { bg: C.greenL, txt: C.green   };
  if (s === 'Locked')    return { bg: 'var(--color-success-light)', txt: 'var(--color-success)' };
  return { bg: '#f1f5f9', txt: C.muted };
};

// ── Payslip Detail Panel (right slide-in) ──────────────────────────────────────
function PayslipPanel({ emp, onClose }) {
  const { isMobile } = useBreakpoint();
  const [payslips, setPayslips] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    api.get(`/manager/team/payslips/${emp.employeeId}`)
      .then(r => { setPayslips(r.data); if (r.data.length) setSelected(r.data[0]); })
      .finally(() => setLoading(false));
  }, [emp.employeeId]);

  return (
    <Motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 1000, display: 'flex', justifyContent: 'flex-end' }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <Motion.div
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        style={{
          width: '100%', maxWidth: 820, background: C.white,
          height: '100%', display: 'flex', flexDirection: 'column',
          boxShadow: '-12px 0 48px rgba(0,0,0,0.18)',
        }}
      >
        {/* Panel header */}
        <div style={{ padding: '20px 24px', borderBottom: `1px solid ${C.border}`, background: C.bg, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: C.text }}>Payslips — {emp.name}</h2>
            <div style={{ fontSize: '0.77rem', color: C.faint, marginTop: 2 }}>{emp.employeeId} · {emp.department}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.faint, display: 'flex', padding: 4 }}>
            <X size={20} />
          </button>
        </div>

        {loading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.faint, fontSize: '0.9rem' }}>
            Loading payslips…
          </div>
        ) : payslips.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: C.faint, gap: 12 }}>
            <Receipt size={36} style={{ opacity: 0.3 }} />
            <div style={{ fontSize: '0.9rem' }}>No payslips generated yet.</div>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
            {/* Month list sidebar */}
            <div style={{ width: 190, borderRight: `1px solid ${C.border}`, overflowY: 'auto', flexShrink: 0 }}>
              {payslips.map(ps => (
                <div key={`${ps.month}-${ps.year}`} onClick={() => setSelected(ps)}
                  style={{
                    padding: '13px 18px', cursor: 'pointer', fontSize: '0.84rem',
                    borderLeft: selected === ps ? `3px solid ${C.blue}` : '3px solid transparent',
                    background: selected === ps ? C.blueL : 'transparent',
                    color: selected === ps ? C.blue : C.text,
                    fontWeight: selected === ps ? 700 : 500,
                    transition: 'all 0.14s',
                    borderBottom: `1px solid ${C.border}`,
                  }}
                >
                  {ps.month} {ps.year}
                  <div style={{ fontSize: '0.71rem', color: selected === ps ? C.blue : C.faint, fontWeight: 400, marginTop: 2 }}>
                    {fmt(ps.netSalary)}
                  </div>
                </div>
              ))}
            </div>

            {/* Payslip detail */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
              {selected && (
                <>
                  {/* Month + status row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: C.text }}>
                      {selected.month} {selected.year}
                    </h3>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {selected.status && (
                        <span style={{ padding: '3px 12px', borderRadius: 20, fontSize: '0.74rem', fontWeight: 600, ...statusStyle(selected.status) }}>
                          {selected.status}
                        </span>
                      )}
                      {selected.payDate && (
                        <span style={{ fontSize: '0.74rem', color: C.faint }}>
                          Paid: {formatCalendarDate(selected.payDate, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-IN')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Net pay hero */}
                  <div style={{
                    background: 'linear-gradient(135deg,var(--color-primary) 0%,var(--color-primary) 100%)',
                    borderRadius: 14, padding: '20px 24px', marginBottom: 20, color: C.white,
                    boxShadow: '0 8px 24px rgba(59,130,246,0.28)',
                  }}>
                    <div style={{ fontSize: '0.77rem', opacity: 0.82, marginBottom: 5, fontWeight: 500 }}>Net Take-Home</div>
                    <div style={{ fontSize: '2rem', fontWeight: 900, letterSpacing: '-0.02em' }}>{fmt(selected.netSalary)}</div>
                    <div style={{ marginTop: 10, display: 'flex', gap: 18, fontSize: '0.78rem', opacity: 0.85, flexWrap: 'wrap' }}>
                      <span>Gross: {fmt(selected.grossSalary)}</span>
                      <span>Deductions: {fmt(selected.totalDeductions)}</span>
                      <span>Paid Days: {paidDaysOf(selected)}</span>
                      {selected.taxRegime && <span>Regime: {selected.taxRegime.replace('_', ' ')}</span>}
                    </div>
                  </div>

                  {/* Earnings & Deductions side-by-side */}
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 16 }}>
                    {/* Earnings */}
                    <div style={{ background: C.bg, borderRadius: 13, padding: '16px 18px', border: `1px solid ${C.border}` }}>
                      <h4 style={{ margin: '0 0 12px', fontSize: '0.84rem', fontWeight: 700, color: C.green }}>Earnings</h4>
                      <LineItem label="Basic Salary"      value={selected.basicSalary} />
                      <LineItem label="HRA"               value={selected.hra} />
                      <LineItem label="Conveyance Allowance" value={selected.conveyanceAllowance} />
                      <LineItem label="Medical Allowance" value={selected.medicalAllowance} />
                      <LineItem label="Special Allowance" value={selected.specialAllowance} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, fontWeight: 700, fontSize: '0.87rem', color: C.green }}>
                        <span>Gross Total</span><span>{fmt(selected.grossSalary)}</span>
                      </div>
                    </div>

                    {/* Deductions */}
                    <div style={{ background: C.redL, borderRadius: 13, padding: '16px 18px', border: `1px solid var(--color-danger-light)` }}>
                      <h4 style={{ margin: '0 0 12px', fontSize: '0.84rem', fontWeight: 700, color: C.red }}>Deductions</h4>
                      <LineItem label="PF"               value={selected.pf}              color={C.red} />
                      <LineItem label="ESI"              value={selected.esi}             color={C.red} />
                      <LineItem label="Professional Tax" value={selected.professionalTax} color={C.red} />
                      <LineItem label="TDS"              value={selected.tds}             color={C.red} />
                      <LineItem label="LOP Deduction"    value={selected.lop}             color={C.red} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, fontWeight: 700, fontSize: '0.87rem', color: C.red }}>
                        <span>Total Deductions</span><span>{fmt(selected.totalDeductions)}</span>
                      </div>
                    </div>
                  </div>

                  {/* LOP note */}
                  {selected.lopDays > 0 && (
                    <div style={{ background: C.amberL, borderRadius: 10, padding: '11px 16px', border: `1px solid #fde68a`, fontSize: '0.81rem', color: 'var(--color-warning-text)', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <AlertCircle size={14} />
                      LOP: {selected.lopDays} day{selected.lopDays !== 1 ? 's' : ''} · Deduction: {fmt(selected.lop)}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Motion.div>
    </Motion.div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function ManagerPayslips() {
  const navigate  = useNavigate();
  const today     = new Date();
  const [month, setMonth]   = useState(today.getMonth() + 1);
  const [year,  setYear]    = useState(today.getFullYear());
  const [periodReady, setPeriodReady] = useState(false);
  const [summary, setSummary] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Open on the pay month the dashboard's Team Net Pay card is for (the last PAID run), not on today's calendar
  // month, which usually has no payslips yet. Otherwise the two screens' totals can never be compared (MGR-DASH-001).
  useEffect(() => {
    let alive = true;
    api.get('/manager/dashboard/stats')
      .then(({ data }) => {
        if (!alive) return;
        const idx = MONTHS.indexOf(data?.netPayMonth);
        if (idx >= 0 && data?.netPayYear) { setMonth(idx + 1); setYear(Number(data.netPayYear)); }
      })
      .catch(() => { /* keep the calendar month */ })
      .finally(() => { if (alive) setPeriodReady(true); });
    return () => { alive = false; };
  }, []);
  const [search,  setSearch]  = useState('');
  const [panelEmp, setPanelEmp] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/manager/team/payslips', { params: { month, year } });
      setSummary(data);
    } catch (e) {
      // The endpoint returns a row per team member (payslip or not), so an empty list only ever means "nobody reports to
      // you" - a failed request must not fall through to that message.
      setSummary([]);
      setError(e?.response?.data?.message || 'Please try again in a moment.');
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { if (periodReady) load(); }, [load, periodReady]);

  const filtered = summary.filter(e => {
    const q = search.toLowerCase();
    return !q || e.name?.toLowerCase().includes(q) || e.employeeId?.toLowerCase().includes(q);
  });

  // The KPI cards describe exactly the rows the table shows (so they can always be checked against it): when a search is
  // active they cover the matching rows, and say so.
  const shown      = filtered.filter(e => e.hasPayslip);
  const generated  = shown.length;
  const totalGross = sumMoney(shown, 'grossSalary');
  const totalNet   = sumMoney(shown, 'netSalary');
  const totalLOP   = shown.reduce((s, e) => s + (Number(e.lopDays) || 0), 0);
  const searching  = search.trim().length > 0;
  const scope      = searching ? ' (filtered)' : '';

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear(y => y - 1); } else setMonth(m => m - 1); };
  const nextMonth = () => {
    const isCurrent = month === today.getMonth() + 1 && year === today.getFullYear();
    if (isCurrent) return;
    if (month === 12) { setMonth(1); setYear(y => y + 1); } else setMonth(m => m + 1);
  };
  const isCurrent = month === today.getMonth() + 1 && year === today.getFullYear();

  const years = Array.from({ length: 3 }, (_, i) => today.getFullYear() - i);

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Header ───────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>Team Payslips</h1>
          <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>
            Read-only view · {MONTHS[month - 1]} {year}
          </p>
        </div>

        {/* Month navigator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
            onClick={prevMonth}
            style={{ width: 36, height: 36, borderRadius: 10, border: `1.5px solid ${C.border}`, background: C.white, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronLeft size={16} color={C.muted} />
          </Motion.button>

          <select value={month} onChange={e => setMonth(Number(e.target.value))}
            style={{ padding: '7px 12px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none' }}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>

          <select value={year} onChange={e => setYear(Number(e.target.value))}
            style={{ padding: '7px 12px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', background: C.white, cursor: 'pointer', outline: 'none' }}>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>

          <Motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.93 }}
            onClick={nextMonth} disabled={isCurrent}
            style={{ width: 36, height: 36, borderRadius: 10, border: `1.5px solid ${C.border}`, background: C.white, cursor: isCurrent ? 'not-allowed' : 'pointer', opacity: isCurrent ? 0.4 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronRight size={16} color={C.muted} />
          </Motion.button>
        </div>
      </Motion.div>

      {/* ── KPI Summary ──────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.38 }}
        style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 22 }}
      >
        {[
          { label: `Payslips Generated${scope}`, value: loading ? '—' : `${generated} / ${filtered.length}`, color: C.blue,  icon: <Receipt size={18} color={C.blue}  /> },
          { label: `Total Gross Pay${scope}`, value: loading ? '—' : fmt(totalGross),                    color: C.green, icon: <Wallet  size={18} color={C.green} /> },
          { label: `Total Net Pay${scope}`, value: loading ? '—' : fmt(totalNet),                      color: C.violet,icon: <Wallet  size={18} color={C.violet}/> },
          { label: `Total LOP Days${scope}`, value: loading ? '—' : fmtN(totalLOP),                     color: C.amber, icon: <TrendingDown size={18} color={C.amber} /> },
        ].map(kpi => (
          <div key={kpi.label} style={{
            flex: '1 1 170px', background: C.white, borderRadius: 13, padding: '16px 20px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)', border: `1px solid ${C.border}`,
            borderLeft: `4px solid ${kpi.color}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              {kpi.icon}
              <span style={{ fontSize: '0.77rem', color: C.muted, fontWeight: 500 }}>{kpi.label}</span>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: C.text }}>{kpi.value}</div>
          </div>
        ))}
      </Motion.div>

      {/* ── Search ───────────────────────────────────── */}
      <div style={{ position: 'relative', maxWidth: 320, marginBottom: 18 }}>
        <Search size={14} color={C.faint} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search employee…"
          style={{ width: '100%', padding: '8px 12px 8px 34px', borderRadius: 10, border: `1.5px solid ${C.border}`, fontSize: '0.87rem', outline: 'none', background: C.white, boxSizing: 'border-box' }} />
      </div>

      {/* ── Table ────────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18, duration: 0.42 }}
        style={{ background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
      >
        {loading ? (
          <div style={{ padding: '48px', textAlign: 'center', color: C.faint, fontSize: '0.9rem' }}>Loading payslips…</div>
        ) : error ? (
          <div style={{ padding: '56px', textAlign: 'center', color: C.faint }}>
            <AlertCircle size={32} style={{ marginBottom: 10, opacity: 0.5 }} />
            <div style={{ fontSize: '0.94rem', fontWeight: 600, color: C.muted, marginBottom: 6 }}>Couldn't load team payslips</div>
            <div style={{ fontSize: '0.8rem', maxWidth: 340, margin: '0 auto' }}>{error}</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '56px', textAlign: 'center', color: C.faint }}>
            <Receipt size={32} style={{ marginBottom: 10, opacity: 0.3 }} />
            <div style={{ fontSize: '0.94rem', fontWeight: 600, color: C.muted, marginBottom: 6 }}>
              {search ? 'No team members match your search' : 'No one reports to you yet'}
            </div>
            <div style={{ fontSize: '0.8rem', maxWidth: 340, margin: '0 auto' }}>
              {search
                ? 'Try a different name or employee ID.'
                : 'This page lists your direct reports. If someone should be here, ask HR to set you as their Reporting Manager (your email address).'}
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ background: C.bg, borderBottom: `2px solid ${C.border}` }}>
                  {['Employee', 'Department', 'Gross', 'Deductions', 'Net Pay', 'LOP', 'Status', 'Pay Date', ''].map(h => (
                    <th key={h} style={{ padding: '11px 14px', textAlign: 'left', color: C.muted, fontWeight: 600, whiteSpace: 'nowrap', fontSize: '0.77rem', letterSpacing: '0.02em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(emp => {
                  const ss = emp.hasPayslip ? statusStyle(emp.status) : { bg: '#f1f5f9', txt: C.faint };
                  return (
                    <tr key={emp.employeeId}
                      style={{ borderBottom: `1px solid ${C.border}`, transition: 'background 0.12s' }}
                      onMouseEnter={e => e.currentTarget.style.background = C.bg}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '12px 14px', cursor: 'pointer' }}
                        onClick={() => navigate(`/manager/team/${emp.employeeId}`)}>
                        <div style={{ fontWeight: 600, color: C.text }}>{emp.name}</div>
                        <div style={{ fontSize: '0.7rem', color: C.faint }}>{emp.employeeId}</div>
                      </td>
                      <td style={{ padding: '12px 14px', color: C.textMid }}>{emp.department || '—'}</td>

                      {emp.hasPayslip ? (
                        <>
                          <td style={{ padding: '12px 14px', fontWeight: 600, color: C.green }}>{fmt(emp.grossSalary)}</td>
                          <td style={{ padding: '12px 14px', fontWeight: 600, color: C.red }}>{fmt(emp.totalDeductions)}</td>
                          <td style={{ padding: '12px 14px', fontWeight: 800, color: C.text, fontSize: '0.9rem' }}>{fmt(emp.netSalary)}</td>
                          <td style={{ padding: '12px 14px', fontWeight: 700, color: emp.lopDays > 0 ? C.amber : C.faint }}>
                            {emp.lopDays ?? 0}
                          </td>
                          <td style={{ padding: '12px 14px' }}>
                            <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 600, ...ss }}>
                              {emp.status}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', color: C.muted, fontSize: '0.81rem' }}>
                            {emp.payDate ? formatCalendarDate(emp.payDate, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-IN') : '—'}
                          </td>
                        </>
                      ) : (
                        <td colSpan={6} style={{ padding: '12px 14px', color: C.faint, fontSize: '0.81rem', textAlign: 'center' }}>
                          No payslip for {MONTHS[month - 1]} {year}
                        </td>
                      )}

                      <td style={{ padding: '12px 14px' }}>
                        <Motion.button
                          whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                          onClick={() => setPanelEmp(emp)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: 5,
                            padding: '5px 13px', borderRadius: 8, cursor: 'pointer',
                            background: C.blueL, color: 'var(--color-primary-hover)', fontWeight: 600,
                            fontSize: '0.74rem', border: `1px solid ${C.blueB}`,
                          }}
                        >
                          <Eye size={13} /> History
                        </Motion.button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Motion.div>

      {/* ── Payslip detail panel ─────────────────────── */}
      <AnimatePresence>
        {panelEmp && (
          <PayslipPanel emp={panelEmp} onClose={() => setPanelEmp(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}
