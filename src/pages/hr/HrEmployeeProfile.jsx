import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion as Motion } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import {
  ArrowLeft, Mail, Phone, MapPin, CalendarDays,
  ShieldCheck, ShieldAlert, User, Landmark, Clock,
  Eye, EyeOff, Copy, Check, X, AlertCircle, Briefcase, ChevronRight, UserCheck, DollarSign,
} from 'lucide-react';
import api from '../../services/api';
import TaxRegimeOverrideModal from '../../components/employees/TaxRegimeOverrideModal';
import SalaryStructureTable from '../../components/employees/SalaryStructureTable';
import IssuedDocuments from '../../components/documents/IssuedDocuments';
import { formatINR } from '../../utils/formatINR';
import { formatDateTimeIST, formatCalendarDate } from '../../utils/dateTime';
import RegimeHistory from '../../components/employees/RegimeHistory';
import { regimeSinceLine, regimeWord } from '../../components/employees/regimeHelpers';
import AbsentNote from '../../components/AbsentNote';
import { annualCtcFor } from '../../utils/salaryStructure';

/* ══════════════════════════════════════════════════════════════════════════
   HR · Executive Employee Dossier — Warm Copper Theme.
   Matches the HR Portal's signature Warm Copper/Amber palette (#B45309).
   Focused on HR People Management, Statutory Credentials, Salary Structure,
   and Attendance Vitals.
   ══════════════════════════════════════════════════════════════════════════ */

const P = {
  copper: '#B45309', copperL: '#FFFBEB', copperDark: '#78350F', copperBorder: '#FDE68A',
  ink: 'var(--color-ink)', muted: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#FDFBF7', white: '#ffffff',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
};

const fmtDate = (v) => v
  ? formatCalendarDate(v, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-IN')
  : '—';
const fmtINR = (v) => (v == null || v === '') ? '—' : formatINR(v);
const initials = (n) => (n || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
const avatarHue = (name) => ((name || '?').charCodeAt(0) * 37 + ((name || '??').charCodeAt(1) || 0) * 13) % 360;
const mask = (v, show = 4) => !v ? '—' : '•'.repeat(Math.max(0, String(v).length - show)) + String(v).slice(-show);
const maskAadhaar = (v) => !v ? '—' : `XXXX XXXX ${String(v).slice(-4)}`;
const maskPan = (v) => !v ? '—' : `${String(v).slice(0, 3)}XX${String(v).slice(-3)}`;

const tenureText = (join) => {
  if (!join) return '—';
  const s = new Date(join), n = new Date();
  const m = (n.getFullYear() - s.getFullYear()) * 12 + (n.getMonth() - s.getMonth());
  if (m < 0) return `Joins ${fmtDate(join)}`;
  return `${Math.floor(m / 12)}y ${m % 12}m tenure`;
};

const ageText = (dob) => {
  if (!dob) return '—';
  const b = new Date(dob), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return `${a} years`;
};

const READINESS_CHECKS = [
  { key: 'panNumber', label: 'PAN number' },
  { key: 'aadhaarNumber', label: 'Aadhaar' },
  { key: 'uan', label: 'UAN' },
  { key: 'bankName', label: 'Bank name' },
  { key: 'bankAccountNumber', label: 'Account number' },
  { key: 'ifscCode', label: 'IFSC code' },
];
const hardBlockers = (e) => ['panNumber', 'bankName', 'bankAccountNumber', 'ifscCode'].filter(k => !e[k]);

// Covers all 7 real Employee.status values (see EditEmployeeModal's Status dropdown).
// 'Inactive' is deliberately absent — nothing in the app ever sets it.
const statusColors = (s) => {
  if (s === 'Active') return { bg: P.greenL, txt: P.green };
  if (s === 'Terminated' || s === 'Absconded' || s === 'Deceased') return { bg: P.redL, txt: P.red };
  if (s === 'Probation' || s === 'Notice Period' || s === 'On Leave') return { bg: P.copperL, txt: P.copper };
  return { bg: P.copperL, txt: P.copper };
};

// ── UI Atoms ─────────────────────────────────────────────────────────────────
function Field({ label, value, mono, copyable }) {
  const [copied, setCopied] = useState(false);
  const doCopy = () => {
    if (!value || value === '—') return;
    navigator.clipboard.writeText(String(value));
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: P.muted, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 600, color: value && value !== '—' ? P.ink : P.muted, fontFamily: mono ? "'JetBrains Mono', ui-monospace, monospace" : 'inherit', wordBreak: 'break-word' }}>
        <span>{value || '—'}</span>
        {copyable && value && value !== '—' && (
          <button onClick={doCopy} title="Copy" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: copied ? P.green : P.muted, padding: 2, display: 'flex' }}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        )}
      </div>
    </div>
  );
}

function SensitiveField({ label, value, formatter, note }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 700, color: P.muted, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13.5, fontWeight: 600, color: P.ink }}>
        <span style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>
          {value ? (revealed ? value : (formatter ? formatter(value) : mask(value))) : '—'}
        </span>
        {value && (
          <button onClick={() => setRevealed(r => !r)} title={revealed ? 'Hide' : 'Reveal'}
            style={{ border: 'none', background: revealed ? P.copperL : '#FEF3C7', color: revealed ? P.copperDark : P.copper, padding: '3px 8px', borderRadius: 6, fontSize: 10.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {revealed ? <EyeOff size={11} /> : <Eye size={11} />}
            {revealed ? 'Hide' : 'Reveal'}
          </button>
        )}
      </div>
      {note && <div style={{ fontSize: 10, color: P.muted, marginTop: 3 }}>{note}</div>}
    </div>
  );
}

function SectionCard({ title, icon, children, minWidth = '280px' }) {
  return (
    <div style={{ background: P.white, border: `1px solid ${P.border}`, borderRadius: 18, padding: '22px 24px', boxShadow: '0 2px 10px rgba(180,83,9,0.04)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 16, paddingBottom: 12, borderBottom: `1px solid ${P.border}` }}>
        <span style={{ width: 30, height: 30, borderRadius: 10, background: P.copperL, color: P.copper, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</span>
        <h3 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 800, color: P.ink, letterSpacing: '-0.01em' }}>{title}</h3>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${minWidth}, 1fr))`, gap: '18px 24px' }}>
        {children}
      </div>
    </div>
  );
}

// ── Chart Tooltip ────────────────────────────────────────────────────────────
function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: P.white, border: `1px solid ${P.border}`, borderRadius: 9, padding: '8px 13px', fontSize: '0.8rem', boxShadow: '0 4px 16px rgba(0,0,0,0.1)' }}>
      <div style={{ fontWeight: 700, color: P.ink, marginBottom: 4 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 2 }}>
          <span style={{ width: 8, height: 8, borderRadius: 3, background: p.fill }} />
          <span style={{ color: P.muted }}>{p.name}:</span>
          <span style={{ fontWeight: 600, color: P.ink }}>{p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ── Attendance & Leave Tab ───────────────────────────────────────────────────
function AttendanceTab({ employeeId }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!employeeId) return;
    api.get(`/hr/employees/${employeeId}/attendance-history`)
      .then(r => setHistory(r.data || []))
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, [employeeId]);

  if (loading) return <div style={{ padding: 48, textAlign: 'center', color: P.muted, fontSize: '0.9rem' }}>Loading attendance history…</div>;

  const chartData = [...history].slice(0, 6).reverse().map(r => ({
    name: (r.month || '').slice(0, 3),
    Present: r.presentDays || 0,
    'Absent': r.absentDays || 0,   // absentDays = allocated paid leave (HRMS 'A' + paid half-days)
    LOP: r.lopDays || 0,
  }));

  return (
    <div style={{ padding: '22px 24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 800, color: P.ink }}>Attendance & Leave History</h4>
        <div style={{ display: 'flex', gap: 14, fontSize: '0.74rem', color: P.muted }}>
          {[{ c: P.green, l: 'Present' }, { c: 'var(--color-primary)', l: 'Absent' }, { c: P.copper, l: 'LOP' }].map(x => (
            <span key={x.l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: x.c }} />{x.l}
            </span>
          ))}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={chartData} barCategoryGap="30%">
          <CartesianGrid strokeDasharray="3 3" stroke="#FDE68A" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: P.muted }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: P.muted }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTip />} />
          <Bar dataKey="Present" fill={P.green} radius={[4, 4, 0, 0]} maxBarSize={20} />
          <Bar dataKey="Absent" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={20} />
          <Bar dataKey="LOP" fill={P.copper} radius={[4, 4, 0, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>

      <AbsentNote style={{ marginTop: 10 }} />
      <div style={{ overflowX: 'auto', marginTop: 8 }}>
        <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
          <thead>
            <tr style={{ background: P.copperL, borderBottom: `2px solid ${P.copperBorder}` }}>
              {['Cycle / Month', 'Present Days', 'Absent', 'LOP Days', 'CL', 'SL', 'Status', 'Remarks'].map(h => (
                <th key={h} style={{ padding: '10px 16px', textAlign: 'left', color: P.copperDark, fontWeight: 800, fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.map((r, i) => (
              <tr key={i} style={{ borderBottom: `1px solid ${P.border}` }}>
                <td style={{ padding: '11px 16px', fontWeight: 700, color: P.ink }}>{r.month} {r.year}</td>
                <td style={{ padding: '11px 16px', fontWeight: 700, color: P.green }}>{r.presentDays ?? '—'}</td>
                <td style={{ padding: '11px 16px', fontWeight: 700, color: r.absentDays > 0 ? 'var(--color-primary)' : P.muted }}>{r.absentDays ?? '—'}</td>
                <td style={{ padding: '11px 16px', fontWeight: 700, color: r.lopDays > 0 ? P.copper : P.muted }}>{r.lopDays ?? '—'}</td>
                <td style={{ padding: '11px 16px', color: P.muted }}>{r.clDays ?? 0}</td>
                <td style={{ padding: '11px 16px', color: P.muted }}>{r.slDays ?? 0}</td>
                <td style={{ padding: '11px 16px' }}>
                  <span style={{
                    padding: '3px 10px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 700,
                    background: r.status === 'Approved' ? P.greenL : P.copperL,
                    color: r.status === 'Approved' ? P.green : P.copper,
                  }}>{r.status || 'Synced'}</span>
                </td>
                <td style={{ padding: '11px 16px', fontSize: '0.75rem', color: P.muted }}>{r.remarks || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────
export default function HrEmployeeProfile() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [emp, setEmp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('record');
  const [showStructure, setShowStructure] = useState(false);
  const [regimeStatus, setRegimeStatus] = useState(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [showRegimeHistory, setShowRegimeHistory] = useState(false);

  // Tax-declaration endpoints key by the business employeeId (e.g. "EMP-DEMO"),
  // not the numeric route :id.
  const fetchRegimeStatus = async (empId) => {
    if (!empId) return;
    try {
      const { data } = await api.get(`/tax-declaration/${empId}/regime-status`);
      setRegimeStatus(data);
    } catch { /* non-critical — badge just stays hidden */ }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/employees/${id}`);
      setEmp(data);
      fetchRegimeStatus(data?.employeeId);
    } catch {
      setEmp(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);


  if (loading) {
    return (
      <div style={{ padding: 28, background: P.bg, minHeight: '100vh' }}>
        <div style={{ height: 160, borderRadius: 20, background: P.border, animation: 'hrpSk 1.4s infinite alternate', marginBottom: 20 }} />
        <div style={{ height: 400, borderRadius: 20, background: P.border, animation: 'hrpSk 1.4s infinite alternate' }} />
        <style>{`@keyframes hrpSk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
      </div>
    );
  }

  if (!emp) {
    return (
      <div style={{ padding: 60, textAlign: 'center', background: P.bg, minHeight: '100vh' }}>
        <AlertCircle size={34} color={P.red} style={{ marginBottom: 12 }} />
        <div style={{ fontSize: '1rem', fontWeight: 700, color: P.ink, marginBottom: 16 }}>Employee not found.</div>
        <button onClick={() => navigate('/hr/employees')}
          style={{ padding: '10px 20px', background: P.copper, color: '#fff', border: 'none', borderRadius: 9, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
          Back to People
        </button>
      </div>
    );
  }

  const ss = statusColors(emp.status || 'Active');
  const hue = avatarHue(emp.name);
  const missing = READINESS_CHECKS.filter(c => !emp[c.key]);
  const blockers = hardBlockers(emp);
  const readyScore = READINESS_CHECKS.length - missing.length;

  return (
    <div style={{ padding: '24px 28px 48px', background: P.bg, minHeight: '100vh', boxSizing: 'border-box' }}>
      <style>{`
        @keyframes hrpSk { from { opacity: 1 } to { opacity: 0.45 } }
        .hrTabPill { transition: all 0.16s ease; }
        .hrTabPill:hover { color: ${P.copper} !important; }
      `}</style>

      {/* Back button */}
      <Motion.button initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} whileHover={{ x: -3 }}
        onClick={() => navigate('/hr/employees')}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: 'none', border: 'none', cursor: 'pointer', color: P.muted, fontSize: '0.84rem', fontWeight: 700, marginBottom: 16 }}>
        <ArrowLeft size={15} /> Back to People Directory
      </Motion.button>

      {/* ── 1. HR PORTAL EXECUTIVE DOSSIER HEADER (WARM COPPER THEME) ── */}
      <Motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        style={{
          background: P.white, borderRadius: 20, border: `1px solid ${P.border}`,
          borderTop: `4px solid ${P.copper}`, padding: '22px 26px', marginBottom: 20,
          boxShadow: '0 4px 18px rgba(180,83,9,0.06)',
        }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 20 }}>
          
          {/* Identity Left */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{
              width: 68, height: 68, borderRadius: 20, flexShrink: 0,
              background: `hsl(${hue},45%,91%)`, color: `hsl(${hue},45%,24%)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 800, fontSize: 25, border: `2px solid ${P.copperBorder}`,
              boxShadow: '0 4px 14px rgba(180,83,9,0.12)', userSelect: 'none',
            }}>
              {initials(emp.name)}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: P.ink, letterSpacing: '-0.02em' }}>{emp.name}</h1>
                <span style={{ padding: '3px 11px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 800, background: ss.bg, color: ss.txt, textTransform: 'uppercase' }}>
                  {emp.status || 'Active'}
                </span>
                {emp.department && (
                  <span style={{ padding: '3px 10px', borderRadius: 8, fontSize: '0.72rem', fontWeight: 700, background: P.copperL, color: P.copperDark, border: `1px solid ${P.copperBorder}` }}>
                    {emp.department}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.85rem', color: P.muted, fontWeight: 600, marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{emp.designation || emp.role}</span>
                <span>·</span>
                <span style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace", color: P.copperDark, fontWeight: 700 }}>{emp.employeeId}</span>
                <span>·</span>
                <span>{tenureText(emp.joinDate)}</span>
              </div>
            </div>
          </div>

          {/* Header Actions & Readiness Right */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            
            {/* HR Readiness Score Pill */}
            <div style={{ background: blockers.length === 0 ? P.greenL : P.copperL, padding: '10px 16px', borderRadius: 12, border: `1px solid ${blockers.length === 0 ? P.green + '44' : P.copperBorder}`, display: 'flex', alignItems: 'center', gap: 8 }}>
              {blockers.length === 0 ? <ShieldCheck size={16} color={P.green} /> : <ShieldAlert size={16} color={P.copper} />}
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, color: blockers.length === 0 ? P.green : P.copper, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Statutory Readiness</div>
                <div style={{ fontSize: '0.95rem', fontWeight: 900, color: P.ink }}>{readyScore}/{READINESS_CHECKS.length} Verified</div>
              </div>
            </div>

          </div>

        </div>
      </Motion.div>

      {/* ── 2. HR DOSSIER TAB NAVIGATION (WARM AMBER / COPPER THEME - 3 CLEAN TABS) ── */}
      <Motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05, duration: 0.35 }}
        style={{ display: 'flex', gap: 6, background: '#FEF3C7', borderRadius: 14, padding: 5, marginBottom: 20, overflowX: 'auto', border: `1px solid ${P.copperBorder}` }}>
        {[
          { id: 'record', label: 'Personal & Employment Vitals', icon: <User size={15} /> },
          { id: 'comp', label: 'Compensation & Statutory Credentials', icon: <Landmark size={15} /> },
          { id: 'attendance', label: 'Attendance & Leave History', icon: <Clock size={15} /> },
        ].map(t => {
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className="hrTabPill"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 20px',
                border: 'none', cursor: 'pointer', fontSize: '0.84rem', fontFamily: 'inherit',
                fontWeight: active ? 800 : 600, borderRadius: 10,
                background: active ? P.white : 'transparent',
                color: active ? P.copperDark : P.copper,
                boxShadow: active ? '0 2px 8px rgba(180,83,9,0.14)' : 'none',
                whiteSpace: 'nowrap',
              }}>
              {t.icon}{t.label}
            </button>
          );
        })}
      </Motion.div>

      {/* ── 3. MAIN DOSSIER CANVAS ─────────────────────────────────────────── */}
      <div>

          {/* TAB 1: PERSONAL & EMPLOYMENT VITALS */}
          {tab === 'record' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
              <SectionCard title="Personal Vitals" icon={<User size={15} />}>
                <Field label="First Name" value={emp.firstName || emp.name} />
                <Field label="Last Name" value={emp.lastName} />
                <Field label="Date of Birth" value={fmtDate(emp.dateOfBirth)} />
                <Field label="Age" value={ageText(emp.dateOfBirth)} />
                <Field label="Gender" value={emp.gender} />
                <Field label="Marital Status" value={emp.maritalStatus} />
                <Field label="Blood Group" value={emp.bloodGroup} />
                <Field label="Nationality" value={emp.nationality || 'Indian'} />
                <Field label="Phone Number" value={emp.phone} copyable />
                <Field label="Email Address" value={emp.email} copyable />
              </SectionCard>

              <SectionCard title="Employment Vitals" icon={<Briefcase size={15} />}>
                <Field label="Employee ID" value={emp.employeeId} mono copyable />
                <Field label="Department" value={emp.department} />
                <Field label="Designation" value={emp.designation || emp.role} />
                <Field label="Employment Type" value={emp.employmentType} />
                <Field label="Join Date" value={fmtDate(emp.joinDate)} />
                <Field label="Tenure" value={tenureText(emp.joinDate)} />
                <Field label="Reporting Manager" value={emp.reportingManager} />
                <Field label="Work Location" value={emp.workLocation} />
                <Field label="Work State" value={emp.workState} />
              </SectionCard>

              <SectionCard title="Address & Emergency Contact" icon={<MapPin size={15} />}>
                <Field label="Residential Address" value={emp.address} />
                <Field label="Emergency Contact" value={emp.emergencyContactName ? (emp.relationship ? `${emp.emergencyContactName} (${emp.relationship})` : emp.emergencyContactName) : (emp.emergencyContact && !/^[0-9]+$/.test(emp.emergencyContact) && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(emp.emergencyContact) ? emp.emergencyContact : '—')} />
                <Field label="Emergency Phone" value={emp.emergencyContactPhone || (emp.emergencyContact && /^[0-9]+$/.test(emp.emergencyContact) && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(emp.emergencyContact) ? emp.emergencyContact : null)} copyable />
              </SectionCard>
            </div>
          )}

          {/* TAB 2: COMPENSATION & STATUTORY CREDENTIALS */}
          {tab === 'comp' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
              <SectionCard title="Compensation Structure" icon={<Landmark size={15} />}>
                <SensitiveField label="Monthly Gross Salary" value={emp.salary != null ? fmtINR(emp.salary) : null} formatter={() => '₹ • • • • •'} />
                <SensitiveField label="Annual CTC" value={emp.annualCtc || emp.salary ? fmtINR(emp.annualCtc || annualCtcFor(emp.salary)) : null} formatter={() => '₹ • • • • • • •'} note="As configured in employee salary details." />
                <Field label="Variable Pay %" value={emp.variablePayPct ? `${emp.variablePayPct}%` : '—'} />
                <div>
                  <Field label="Tax Regime" value={emp.taxRegime === 'OLD_REGIME' ? 'Old Tax Regime' : 'New Tax Regime'} />
                  {regimeStatus && (
                    <div data-testid="regime-since" style={{ fontSize: 11.5, color: P.muted, marginTop: 4 }}>
                      {regimeSinceLine(regimeStatus.history, regimeStatus.regime, 'No switch on record — as set up with the profile')}
                    </div>
                  )}
                  {regimeStatus?.pendingRequest && (
                    <div data-testid="regime-pending" style={{ fontSize: 11.5, color: P.amber, marginTop: 4 }}>
                      ⏳ Switch to the {regimeWord(regimeStatus.pendingRequest.requestedRegime)} requested{' '}
                      {formatDateTimeIST(regimeStatus.pendingRequest.createdAt)} — decide it under Tax Regime Changes.
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6 }}>
                    <button
                      onClick={() => setOverrideOpen(true)}
                      style={{
                        fontSize: 11, fontWeight: 700, color: P.copper,
                        background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                        textDecoration: 'underline',
                      }}
                    >
                      Change regime
                    </button>
                    <button
                      data-testid="regime-history-toggle"
                      onClick={() => setShowRegimeHistory(v => !v)}
                      aria-expanded={showRegimeHistory}
                      style={{
                        fontSize: 11, fontWeight: 700, color: P.copper,
                        background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                        textDecoration: 'underline',
                      }}
                    >
                      {showRegimeHistory ? 'Hide history' : 'Regime history'}
                    </button>
                  </div>
                  {showRegimeHistory && (
                    <div style={{ marginTop: 8 }}>
                      <RegimeHistory history={regimeStatus?.history} />
                    </div>
                  )}
                </div>
              </SectionCard>

              <div style={{ gridColumn: '1 / -1' }}>
                <SectionCard title="Salary Structure & Gross CTC" icon={<Landmark size={15} />} minWidth="100%">
                  {!emp.salary ? (
                    <div style={{ fontSize: 13, color: P.muted }}>Monthly Gross not set.</div>
                  ) : (
                    <div>
                      <button onClick={() => setShowStructure(s => !s)}
                        style={{ border: 'none', background: showStructure ? P.copperL : '#FEF3C7', color: showStructure ? P.copperDark : P.copper, padding: '4px 10px', borderRadius: 6, fontSize: 10.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 12 }}>
                        {showStructure ? <EyeOff size={11} /> : <Eye size={11} />}
                        {showStructure ? 'Hide breakdown' : 'Show Basic/HRA/PF breakdown & Gross CTC'}
                      </button>
                      {showStructure && <SalaryStructureTable monthlyGross={emp.salary} />}
                    </div>
                  )}
                </SectionCard>
              </div>

              <SectionCard title="Statutory Credentials (HR Authorized View)" icon={<ShieldCheck size={15} />}>
                <SensitiveField label="PAN Number" value={emp.panNumber} formatter={maskPan} />
                <SensitiveField label="Aadhaar Number" value={emp.aadhaarNumber} formatter={maskAadhaar} />
                <Field label="UAN (Universal Account No.)" value={emp.uan} mono copyable />
                <Field label="PF Account Number" value={emp.pfNumber} mono copyable />
                <Field label="ESI Number" value={emp.esiNumber || 'Not applicable'} mono />
              </SectionCard>

              <SectionCard title="Bank Account Details (NEFT File Payout)" icon={<Landmark size={15} />}>
                <Field label="Bank Name" value={emp.bankName} />
                <SensitiveField label="Account Number" value={emp.bankAccountNumber} formatter={(v) => mask(v, 4)} />
                <Field label="IFSC Code" value={emp.ifscCode} mono copyable />
                <Field label="Account Type" value={emp.bankAccountNumber ? (emp.accountType || 'Savings') : '—'} />
              </SectionCard>
            </div>
          )}

          {/* TAB 3: ATTENDANCE & LEAVE HISTORY */}
          {tab === 'attendance' && (
            <div style={{ background: P.white, borderRadius: 18, border: `1px solid ${P.border}`, overflow: 'hidden', boxShadow: '0 2px 10px rgba(180,83,9,0.04)' }}>
              <AttendanceTab employeeId={emp.employeeId} />
            </div>
          )}

          <IssuedDocuments employeeId={emp.employeeId} />

      </div>

      {/* Tax regime override — HR-only; the employee's self-service was removed,
          so this is the only place a regime changes (only on the employee's request) */}
      {overrideOpen && (
        <TaxRegimeOverrideModal
          employeeId={emp.employeeId}
          currentRegime={emp.taxRegime}
          onClose={() => setOverrideOpen(false)}
          onSaved={(regime) => {
            setEmp(prev => ({ ...prev, taxRegime: regime }));
            fetchRegimeStatus(emp.employeeId);
          }}
        />
      )}
    </div>
  );
}
