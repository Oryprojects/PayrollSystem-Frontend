import AttendanceDaysCard from '../user/AttendanceDaysCard';
import { canonMonth } from '../../utils/monthName';
import { formatCalendarDate } from '../../utils/dateTime';
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { motion as Motion } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import {
  ArrowLeft, Mail, Phone, MapPin, Briefcase, Calendar,
  User, AlertCircle, Receipt,
} from 'lucide-react';
import api from '../../services/api';
import SalaryStructureTable from '../../components/employees/SalaryStructureTable';
import { formatINR } from '../../utils/formatINR';
import AbsentNote from '../../components/AbsentNote';

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Colors ────────────────────────────────────────────────────────────────────
const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  violet: 'var(--color-primary)',
  text: 'var(--color-ink)', textMid: 'var(--color-ink-muted)',
  muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const fmt = formatINR;

// Paid Days is worked out by the server, the same way the payslip PDF prints it: the cycle's calendar days (weekends and
// holidays included; for a joiner, from the joining date) minus LOP days. `workingDays` is a Mon-Fri count, so it is not
// the base: 23 working days - 2 LOP would read 21 here while the PDF says 29.
const paidDaysOf = (ps) => {
  if (!ps || ps.paidDays == null) return '—';
  return Number.isInteger(ps.paidDays) ? ps.paidDays : ps.paidDays.toFixed(1);
};

// ── Payslip line item (module-scope to avoid react-hooks/static-components) ──
const PayLine = ({ label, value, color }) => value > 0 ? (
  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: `1px solid ${C.border}`, fontSize: '0.81rem' }}>
    <span style={{ color: C.muted }}>{label}</span>
    <span style={{ fontWeight: 600, color: color || C.text }}>{fmt(value)}</span>
  </div>
) : null;

const STATUS = {
  Active:    { bg: C.greenL, txt: C.green  },
  Inactive:  { bg: C.redL,   txt: C.red    },
  Probation: { bg: C.amberL, txt: C.amber  },
};
const statusStyle = (s) => STATUS[s] || { bg: '#f1f5f9', txt: C.muted };

// ── Avatar ─────────────────────────────────────────────────────────────────────
function Avatar({ name, size = 80 }) {
  const initials = (name || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const hue      = ((name || '').charCodeAt(0) * 37 + (name || '').charCodeAt(1) * 13) % 360;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0,
      background: `hsl(${hue},55%,88%)`, color: `hsl(${hue},55%,28%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 800, fontSize: size * 0.34,
      border: `3px solid rgba(255,255,255,0.6)`,
      boxShadow: '0 4px 16px rgba(0,0,0,0.14)',
      userSelect: 'none',
    }}>
      {initials}
    </div>
  );
}

// ── Info row ──────────────────────────────────────────────────────────────────
function InfoRow({ label, value }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', padding: '9px 0', borderBottom: `1px solid ${C.border}`, gap: 12, alignItems: 'flex-start' }}>
      <span style={{ width: 170, flexShrink: 0, fontSize: '0.8rem', color: C.muted, fontWeight: 500, paddingTop: 1 }}>{label}</span>
      <span style={{ fontSize: '0.86rem', color: C.text, fontWeight: 500, flex: 1 }}>{value}</span>
    </div>
  );
}

// ── Recharts tooltip ───────────────────────────────────────────────────────────
function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 9, padding: '8px 13px', fontSize: '0.8rem', boxShadow: '0 4px 16px rgba(0,0,0,0.1)' }}>
      <div style={{ fontWeight: 700, color: C.text, marginBottom: 4 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2 }}>
          <div style={{ width: 8, height: 8, borderRadius: 3, background: p.fill }} />
          <span style={{ color: C.muted }}>{p.name}:</span>
          <span style={{ fontWeight: 600, color: C.text }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ── Attendance Tab ─────────────────────────────────────────────────────────────
function AttendanceTab({ empId }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dayKey, setDayKey] = useState('');          // "<month number>-<year>" of the month shown day by day; '' = the newest in the history

  useEffect(() => {
    api.get(`/manager/team/attendance/history/${empId}`)
      .then(r => setHistory(r.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [empId]);

  if (loading) {
    return (
      <div style={{ padding: '48px', textAlign: 'center', color: C.faint }}>
        <div style={{ fontSize: '0.9rem' }}>Loading attendance history…</div>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div style={{ padding: '56px', textAlign: 'center', color: C.faint }}>
        <Calendar size={32} style={{ marginBottom: 10, opacity: 0.3 }} />
        <div style={{ fontSize: '0.9rem', fontWeight: 600, color: C.muted }}>No attendance records yet.</div>
      </div>
    );
  }

  // Chart data — latest 6 months reversed for chronological view
  const chartData = [...history].slice(0, 6).reverse().map(r => ({
    name: (r.month || '').slice(0, 3),
    Present: r.presentDays || 0,
    'Absent': r.absentDays || 0,   // absentDays = allocated paid leave
    LOP:     r.lopDays     || 0,
  }));

  return (
    <div>
      {/* Mini bar chart */}
      <div style={{ padding: '22px 24px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: C.text }}>Attendance Trend (last 6 months)</h4>
          <div style={{ display: 'flex', gap: 12, fontSize: '0.71rem', color: C.muted }}>
            {[{ color: C.green, label: 'Present' }, { color: 'var(--color-primary)', label: 'Absent' }, { color: C.amber, label: 'LOP' }].map(l => (
              <span key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ width: 9, height: 9, borderRadius: 3, background: l.color }} />{l.label}
              </span>
            ))}
          </div>
        </div>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={chartData} barCategoryGap="30%">
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTip />} />
            <Bar dataKey="Present" fill={C.green} radius={[3, 3, 0, 0]} maxBarSize={18} />
            <Bar dataKey="Absent" fill="var(--color-primary)" radius={[3, 3, 0, 0]} maxBarSize={18} />
            <Bar dataKey="LOP"     fill={C.amber} radius={[3, 3, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Day by day - the same view the employee has, for the month picked here */}
      {(() => {
        const options = history
          .map(r => ({ month: MONTH_NAMES.indexOf(canonMonth(r.month)) + 1, year: Number(r.year) }))
          .filter(o => o.month > 0 && o.year > 0);
        if (options.length === 0) return null;
        const chosen = options.find(o => `${o.month}-${o.year}` === dayKey) || options[0];
        return (
          <div style={{ padding: '18px 24px 0' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
              <label htmlFor="mgr-day-month" style={{ fontSize: '0.8rem', fontWeight: 700, color: C.text }}>Day by day for</label>
              <select id="mgr-day-month" value={`${chosen.month}-${chosen.year}`} onChange={e => setDayKey(e.target.value)}
                style={{ padding: '6px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.white, fontSize: '0.82rem', fontWeight: 600, color: C.text }}>
                {options.map(o => (
                  <option key={`${o.month}-${o.year}`} value={`${o.month}-${o.year}`}>{MONTH_NAMES[o.month - 1]} {o.year}</option>
                ))}
              </select>
            </div>
            <AttendanceDaysCard
              endpoint={`/manager/team/attendance/days/${encodeURIComponent(empId)}`}
              month={chosen.month} year={chosen.year} audience="staff" />
          </div>
        );
      })()}

      {/* History table */}
      <AbsentNote style={{ padding: '0 24px' }} />
      <div style={{ overflowX: 'auto', marginTop: 6 }}>
        <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
          <thead>
            <tr style={{ background: C.bg, borderBottom: `2px solid ${C.border}` }}>
              {['Month', 'Year', 'Present', 'Absent', 'LOP', 'Status'].map(h => (
                <th key={h} style={{ padding: '10px 14px', textAlign: 'left', color: C.muted, fontWeight: 600, whiteSpace: 'nowrap', fontSize: '0.77rem' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.map((r, i) => (
              <tr key={i}
                style={{ borderBottom: `1px solid ${C.border}`, transition: 'background 0.12s' }}
                onMouseEnter={e => e.currentTarget.style.background = C.bg}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <td style={{ padding: '10px 14px', fontWeight: 600, color: C.text }}>{r.month}</td>
                <td style={{ padding: '10px 14px', color: C.muted }}>{r.year}</td>
                <td style={{ padding: '10px 14px', fontWeight: 700, color: C.green }}>{r.presentDays ?? '—'}</td>
                <td style={{ padding: '10px 14px', fontWeight: 700, color: r.absentDays > 0 ? 'var(--color-primary)' : C.faint }}>{r.absentDays ?? '—'}</td>
                <td style={{ padding: '10px 14px', fontWeight: 700, color: r.lopDays > 0 ? C.amber : C.faint }}>{r.lopDays ?? '—'}</td>
                <td style={{ padding: '10px 14px' }}>
                  <span style={{
                    padding: '3px 10px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 600,
                    background: r.status === 'Approved' ? C.greenL : C.amberL,
                    color:      r.status === 'Approved' ? C.green  : C.amber,
                  }}>
                    {r.status || '—'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Payslips Tab ──────────────────────────────────────────────────────────────
function PayslipsTab({ empId }) {
  const { isMobile } = useBreakpoint();
  const [payslips, setPayslips] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api.get(`/manager/team/payslips/${empId}`)
      .then(r => { setPayslips(r.data); if (r.data.length) setSelected(r.data[0]); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [empId]);

  if (loading) return <div style={{ padding: '48px', textAlign: 'center', color: C.faint, fontSize: '0.9rem' }}>Loading payslips…</div>;

  if (payslips.length === 0) return (
    <div style={{ padding: '56px', textAlign: 'center', color: C.faint }}>
      <Receipt size={32} style={{ marginBottom: 10, opacity: 0.3 }} />
      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: C.muted }}>No payslips generated yet.</div>
    </div>
  );

  const psStatusStyle = (s) => {
    if (s === 'Generated') return { bg: C.blueL,  txt: 'var(--color-primary-hover)' };
    if (s === 'Approved')  return { bg: C.greenL, txt: C.green   };
    if (s === 'Locked')    return { bg: 'var(--color-success-light)', txt: 'var(--color-success)' };
    return { bg: '#f1f5f9', txt: C.muted };
  };

  // This profile tab and the "Team Payslips" page's drawer (ManagerPayslips.jsx
  // → PayslipPanel) both render the same month-list + Earnings/Deductions detail
  // off the same /manager/team/payslips/{id} endpoint — by design, they're two
  // doors onto the same real payslip records, not a bug. What was missing was
  // any reason to pick one over the other. The drawer is reached FROM a
  // whole-team, one-month snapshot table, so it's already scoped to "drill into
  // one person from this month's roster." This tab lives inside the employee's
  // own profile, alongside Attendance — so it gets the thing the drawer has no
  // use for: a trend across time for THIS one person, mirroring AttendanceTab's
  // chart just above in this same file.
  const trendData = [...payslips].slice(0, 6).reverse().map(ps => ({
    name: (ps.month || '').slice(0, 3),
    Net: ps.netSalary || 0,
    LOP: ps.lop || 0,
  }));

  return (
    <div>
      <div style={{ padding: '22px 24px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: C.text }}>Net Pay Trend (last 6 months)</h4>
          <div style={{ display: 'flex', gap: 12, fontSize: '0.71rem', color: C.muted }}>
            {[{ color: C.green, label: 'Net Pay' }, { color: C.amber, label: 'LOP Deduction' }].map(l => (
              <span key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ width: 9, height: 9, borderRadius: 3, background: l.color }} />{l.label}
              </span>
            ))}
          </div>
        </div>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={trendData} barCategoryGap="30%">
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: C.muted }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTip />} />
            <Bar dataKey="Net" fill={C.green} radius={[3, 3, 0, 0]} maxBarSize={22} />
            <Bar dataKey="LOP" fill={C.amber} radius={[3, 3, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div style={{ display: 'flex', minHeight: 400 }}>
      {/* Month sidebar */}
      <div style={{ width: 185, borderRight: `1px solid ${C.border}`, flexShrink: 0, overflowY: 'auto' }}>
        {payslips.map(ps => (
          <div key={`${ps.month}-${ps.year}`} onClick={() => setSelected(ps)}
            style={{
              padding: '12px 18px', cursor: 'pointer', fontSize: '0.83rem',
              borderLeft: selected === ps ? `3px solid ${C.blue}` : '3px solid transparent',
              background: selected === ps ? C.blueL : 'transparent',
              color: selected === ps ? C.blue : C.text,
              fontWeight: selected === ps ? 700 : 500,
              transition: 'all 0.14s',
              borderBottom: `1px solid ${C.border}`,
            }}
          >
            {ps.month} {ps.year}
            <div style={{ fontSize: '0.7rem', color: selected === ps ? C.blue : C.faint, fontWeight: 400, marginTop: 2 }}>
              {fmt(ps.netSalary)}
            </div>
          </div>
        ))}
      </div>

      {/* Payslip detail */}
      <div style={{ flex: 1, padding: '22px 24px', overflowY: 'auto' }}>
        {selected && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: C.text }}>{selected.month} {selected.year}</h3>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {selected.status && (
                  <span style={{ padding: '3px 11px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 600, ...psStatusStyle(selected.status) }}>
                    {selected.status}
                  </span>
                )}
                {selected.payDate && (
                  <span style={{ fontSize: '0.73rem', color: C.faint }}>
                    Paid: {formatCalendarDate(selected.payDate, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-IN')}
                  </span>
                )}
              </div>
            </div>

            {/* Net pay hero */}
            <div style={{
              background: 'linear-gradient(135deg,var(--color-primary) 0%,var(--color-primary) 100%)',
              borderRadius: 13, padding: '18px 22px', marginBottom: 16, color: C.white,
              boxShadow: '0 6px 20px rgba(59,130,246,0.25)',
            }}>
              <div style={{ fontSize: '0.75rem', opacity: 0.82, marginBottom: 4 }}>Net Take-Home</div>
              <div style={{ fontSize: '1.85rem', fontWeight: 900 }}>{fmt(selected.netSalary)}</div>
              <div style={{ marginTop: 8, fontSize: '0.76rem', opacity: 0.82, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <span>Gross: {fmt(selected.grossSalary)}</span>
                <span>Deductions: {fmt(selected.totalDeductions)}</span>
                <span>Paid Days: {paidDaysOf(selected)}</span>
                {selected.taxRegime && <span>{selected.taxRegime.replace('_', ' ')}</span>}
              </div>
            </div>

            {/* Earnings + Deductions */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
              <div style={{ background: C.bg, borderRadius: 11, padding: '14px 17px', border: `1px solid ${C.border}` }}>
                <h4 style={{ margin: '0 0 10px', fontSize: '0.82rem', fontWeight: 700, color: C.green }}>Earnings</h4>
                <PayLine label="Basic Salary"      value={selected.basicSalary} />
                <PayLine label="HRA"               value={selected.hra} />
                <PayLine label="Conveyance Allowance" value={selected.conveyanceAllowance} />
                <PayLine label="Medical Allowance" value={selected.medicalAllowance} />
                <PayLine label="Special Allowance" value={selected.specialAllowance} />
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 7, fontWeight: 700, fontSize: '0.85rem', color: C.green }}>
                  <span>Gross</span><span>{fmt(selected.grossSalary)}</span>
                </div>
              </div>
              <div style={{ background: C.redL, borderRadius: 11, padding: '14px 17px', border: '1px solid var(--color-danger-light)' }}>
                <h4 style={{ margin: '0 0 10px', fontSize: '0.82rem', fontWeight: 700, color: C.red }}>Deductions</h4>
                <PayLine label="PF"               value={selected.pf}              color={C.red} />
                <PayLine label="ESI"              value={selected.esi}             color={C.red} />
                <PayLine label="Prof. Tax"        value={selected.professionalTax} color={C.red} />
                <PayLine label="TDS"              value={selected.tds}             color={C.red} />
                <PayLine label="LOP"              value={selected.lop}             color={C.red} />
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 7, fontWeight: 700, fontSize: '0.85rem', color: C.red }}>
                  <span>Total</span><span>{fmt(selected.totalDeductions)}</span>
                </div>
              </div>
            </div>

            {selected.lopDays > 0 && (
              <div style={{ marginTop: 12, background: C.amberL, borderRadius: 9, padding: '10px 15px', border: '1px solid #fde68a', fontSize: '0.8rem', color: 'var(--color-warning-text)', display: 'flex', alignItems: 'center', gap: 7 }}>
                <AlertCircle size={13} />
                LOP: {selected.lopDays} day{selected.lopDays !== 1 ? 's' : ''} · Deduction: {fmt(selected.lop)}
              </div>
            )}
          </>
        )}
      </div>
      </div>
    </div>
  );
}

// ── Tab Button ────────────────────────────────────────────────────────────────
function TabBtn({ label, icon, active, onClick }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 7,
      padding: '13px 22px', border: 'none', background: 'none', cursor: 'pointer',
      fontSize: '0.87rem', fontWeight: active ? 700 : 500,
      color: active ? C.blue : C.muted,
      borderBottom: active ? `3px solid ${C.blue}` : '3px solid transparent',
      transition: 'all 0.15s', whiteSpace: 'nowrap',
    }}>
      {icon}
      {label}
    </button>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function EmployeeDetail() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const [emp,     setEmp]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab,     setTab]     = useState('profile');
  const [showStructure, setShowStructure] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/manager/team/${id}`);
      setEmp(data);
    } catch {
      setEmp(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <div style={{ padding: '28px', background: C.bg, minHeight: '100vh' }}>
        <div style={{ marginBottom: 20, display: 'flex', gap: 14 }}>
          <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'var(--color-hairline)', animation: 'sk 1.5s infinite alternate' }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, justifyContent: 'center' }}>
            <div style={{ height: 18, width: '40%', background: 'var(--color-hairline)', borderRadius: 8, animation: 'sk 1.5s infinite alternate' }} />
            <div style={{ height: 13, width: '25%', background: 'var(--color-hairline)', borderRadius: 8, animation: 'sk 1.5s infinite alternate' }} />
          </div>
        </div>
        <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
      </div>
    );
  }

  if (!emp) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: C.red }}>
        <AlertCircle size={32} style={{ marginBottom: 10 }} />
        <div style={{ fontSize: '1rem', fontWeight: 600 }}>Employee not found or access denied.</div>
      </div>
    );
  }

  const ss = statusStyle(emp.status);

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Back button ──────────────────────────────── */}
      <Motion.button
        initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
        whileHover={{ x: -3 }}
        onClick={() => navigate('/manager/team')}
        style={{
          display: 'flex', alignItems: 'center', gap: 7, background: 'none', border: 'none',
          cursor: 'pointer', color: C.muted, fontSize: '0.85rem', fontWeight: 600,
          marginBottom: 22, padding: 0,
        }}
      >
        <ArrowLeft size={16} /> Back to Team
      </Motion.button>

      {/* ── Hero card ────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.42 }}
        style={{
          background: C.white, borderRadius: 18, marginBottom: 20, overflow: 'hidden',
          border: `1px solid ${C.border}`, boxShadow: '0 4px 16px rgba(0,0,0,0.07)',
        }}
      >
        {/* Gradient banner */}
        <div style={{
          height: 90,
          background: 'linear-gradient(135deg,var(--color-primary) 0%,var(--color-primary) 100%)',
          position: 'relative',
        }} />

        {/* Content below banner */}
        <div style={{ padding: '0 28px 24px', position: 'relative' }}>
          {/* Avatar overlapping banner */}
          <div style={{ marginTop: -42, marginBottom: 14 }}>
            <Avatar name={emp.name} size={82} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: C.text }}>{emp.name}</h2>
                <span style={{ padding: '4px 13px', borderRadius: 20, fontSize: '0.76rem', fontWeight: 700, ...ss }}>
                  {emp.status}
                </span>
              </div>
              <div style={{ fontSize: '0.87rem', color: C.muted, marginTop: 4 }}>
                {emp.designation}{emp.department ? ` · ${emp.department}` : ''}
              </div>
              <div style={{ fontSize: '0.78rem', color: C.faint, marginTop: 2 }}>{emp.employeeId}</div>
            </div>

            {/* Quick info chips */}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {emp.employmentType && (
                <span style={{ padding: '5px 12px', borderRadius: 20, fontSize: '0.77rem', fontWeight: 600, background: C.blueL, color: 'var(--color-primary-hover)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Briefcase size={12} /> {emp.employmentType}
                </span>
              )}
              {emp.workLocation && (
                <span style={{ padding: '5px 12px', borderRadius: 20, fontSize: '0.77rem', fontWeight: 600, background: 'var(--color-success-light)', color: 'var(--color-success)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={12} /> {emp.workLocation}
                </span>
              )}
            </div>
          </div>

          {/* Contact row */}
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 14, fontSize: '0.82rem', color: C.muted }}>
            {emp.email && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Mail size={13} style={{ flexShrink: 0 }} /> {emp.email}
              </span>
            )}
            {emp.phone && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Phone size={13} style={{ flexShrink: 0 }} /> {emp.phone}
              </span>
            )}
            {emp.joinDate && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <Calendar size={13} style={{ flexShrink: 0 }} />
                Joined {formatCalendarDate(emp.joinDate, { day: 'numeric', month: 'long', year: 'numeric' }, 'en-IN')}
              </span>
            )}
            {emp.salary && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600, color: C.green }}>
                {formatINR(emp.salary)} / mo
              </span>
            )}
          </div>
        </div>
      </Motion.div>

      {/* ── Tabs ─────────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.42 }}
        style={{ background: C.white, borderRadius: 18, border: `1px solid ${C.border}`, overflow: 'hidden', boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}
      >
        {/* Tab bar */}
        <div style={{ borderBottom: `2px solid ${C.border}`, display: 'flex', padding: '0 8px', overflowX: 'auto' }}>
          <TabBtn label="Profile"    icon={<User size={15} />}     active={tab === 'profile'}    onClick={() => setTab('profile')} />
          <TabBtn label="Attendance" icon={<Calendar size={15} />}  active={tab === 'attendance'} onClick={() => setTab('attendance')} />
          <TabBtn label="Payslips"   icon={<Receipt size={15} />}   active={tab === 'payslips'}   onClick={() => setTab('payslips')} />
        </div>

        {/* Tab content */}
        <div>
            {tab === 'profile' && (
              <div style={{ padding: '24px 28px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: '32px' }}>
                  {/* Employment */}
                  <div>
                    <h3 style={{ margin: '0 0 12px', fontSize: '0.85rem', fontWeight: 700, color: C.blue, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Employment</h3>
                    <InfoRow label="Employee ID"      value={emp.employeeId} />
                    <InfoRow label="Department"       value={emp.department} />
                    <InfoRow label="Designation"      value={emp.designation} />
                    <InfoRow label="Employment Type"  value={emp.employmentType} />
                    <InfoRow label="Join Date"        value={emp.joinDate ? formatCalendarDate(emp.joinDate, { day: 'numeric', month: 'long', year: 'numeric' }, 'en-IN') : null} />
                    <InfoRow label="Probation End"    value={emp.probationEndDate ? formatCalendarDate(emp.probationEndDate, { day: 'numeric', month: 'long', year: 'numeric' }, 'en-IN') : null} />
                    <InfoRow label="Work Location"    value={emp.workLocation} />
                    <InfoRow label="Work State"       value={emp.workState} />
                    <InfoRow label="Status"           value={emp.status} />
                    <InfoRow label="Monthly Salary"   value={emp.salary ? formatINR(emp.salary) : null} />
                    <InfoRow label="Annual CTC"       value={emp.annualCtc ? formatINR(emp.annualCtc) : null} />
                  </div>

                  {/* Personal */}
                  <div>
                    <h3 style={{ margin: '0 0 12px', fontSize: '0.85rem', fontWeight: 700, color: C.violet, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Personal</h3>
                    <InfoRow label="Email"          value={emp.email} />
                    <InfoRow label="Phone"          value={emp.phone} />
                    <InfoRow label="Gender"         value={emp.gender} />
                    <InfoRow label="Date of Birth"  value={emp.dateOfBirth ? formatCalendarDate(emp.dateOfBirth, { day: 'numeric', month: 'long', year: 'numeric' }, 'en-IN') : null} />
                    <InfoRow label="Blood Group"    value={emp.bloodGroup} />
                    <InfoRow label="Nationality"    value={emp.nationality} />
                    <InfoRow label="Address"        value={emp.address} />
                  </div>
                </div>

                {emp.salary && (
                  <div style={{ marginTop: 28 }}>
                    <h3 style={{ margin: '0 0 12px', fontSize: '0.85rem', fontWeight: 700, color: C.green, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Salary Structure &amp; Gross CTC</h3>
                    <button onClick={() => setShowStructure(s => !s)}
                      style={{ border: 'none', background: showStructure ? C.amberL : C.greenL, color: showStructure ? C.amber : C.green, padding: '5px 12px', borderRadius: 6, fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', marginBottom: 12 }}>
                      {showStructure ? 'Hide breakdown' : 'Show Basic/HRA/PF breakdown & Gross CTC'}
                    </button>
                    {showStructure && <SalaryStructureTable monthlyGross={emp.salary} />}
                  </div>
                )}
              </div>
            )}

            {tab === 'attendance' && <AttendanceTab empId={id} />}
            {tab === 'payslips'   && <PayslipsTab   empId={id} />}
        </div>
      </Motion.div>

      <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
    </div>
  );
}
