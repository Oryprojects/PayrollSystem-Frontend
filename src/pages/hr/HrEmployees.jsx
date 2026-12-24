import { formatCalendarDate } from '../../utils/dateTime';
import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Users, Download, Search, X, ChevronRight, Archive,
  ShieldCheck, ShieldAlert, MapPin, Building2,
  HeartHandshake, CalendarDays,
} from 'lucide-react';
import api from '../../services/api';
import { useCompanyData } from '../../context/CompanyDataContext';

/* ══════════════════════════════════════════════════════════════════════════
   HR · People Directory — "People First" identity (teal accent).
   Deliberately NOT the Admin data-table and NOT the Manager card grid:
   a roster grouped by department, with per-person payroll-readiness.
   HR authorization: READ-ONLY — view + export. Add/edit/import/archive/
   restore/permanent-delete are all ADMIN-only (see EmployeeController).
   ══════════════════════════════════════════════════════════════════════════ */

// ── Palette ──────────────────────────────────────────────────────────────────
const P = {
  teal: '#0F766E', tealL: '#E6FBF7', tealDark: '#115E59',
  ink: 'var(--color-ink)', muted: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#F4F7F7', white: '#ffffff',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
};

const fmtDate = (v) => v
  ? formatCalendarDate(v, { day: 'numeric', month: 'short', year: 'numeric' }, 'en-IN')
  : '—';

const initials = (n) => (n || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

const avatarHue = (name) => ((name || '?').charCodeAt(0) * 37 + ((name || '??').charCodeAt(1) || 0) * 13) % 360;

/** Fields a payroll run genuinely needs — same rule the profile page banner uses. */
const payrollBlockers = (e) => {
  const missing = [];
  if (!e.panNumber) missing.push('PAN');
  if (!e.bankName) missing.push('bank name');
  if (!e.bankAccountNumber) missing.push('account no.');
  if (!e.ifscCode) missing.push('IFSC');
  return missing;
};

function Avatar({ name, size = 44 }) {
  const hue = avatarHue(name);
  return (
    <div style={{
      width: size, height: size, borderRadius: 12, flexShrink: 0,
      background: `hsl(${hue},45%,90%)`, color: `hsl(${hue},45%,28%)`,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 800, fontSize: size * 0.36, userSelect: 'none',
    }}>
      {initials(name)}
    </div>
  );
}

function ReadinessPill({ emp }) {
  const missing = payrollBlockers(emp);
  if (missing.length === 0) {
    return (
      <span title="PAN + bank details on file"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 700, background: P.greenL, color: P.green }}>
        <ShieldCheck size={11} /> Payroll-ready
      </span>
    );
  }
  return (
    <span title={`Missing ${missing.join(', ')}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 99, fontSize: '0.7rem', fontWeight: 700, background: P.amberL, color: P.amber }}>
      <ShieldAlert size={11} /> Missing {missing.length === 1 ? missing[0] : `${missing.length} items`}
    </span>
  );
}

// Real values the Edit-modal Status dropdown can write (matches Employees.jsx STATUS_COLOR).
// 'Inactive' is deliberately absent — nothing in the app ever sets it.
const STATUS_DOT_COLOR = {
  'Active':        P.green,
  'Probation':     P.amber,
  'Notice Period': P.amber,
  'On Leave':      P.amber,
  'Terminated':    P.red,
  'Absconded':     P.red,
  'Deceased':      P.red,
};

// Matches the Employment Type options in EditEmployeeModal.jsx — a separate field
// from `status` (see STATUS_DOT_COLOR above), not one of its values.
const EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Intern', 'Consultant'];

function StatusDot({ status }) {
  const color = STATUS_DOT_COLOR[status] || P.amber;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', fontWeight: 600, color: P.muted }}>
      <span style={{ width: 7, height: 7, borderRadius: '50%', background: color }} />
      {status || '—'}
    </span>
  );
}

// ── KPI card ─────────────────────────────────────────────────────────────────
function Kpi({ icon, label, value, tint, tintBg, onClick, active }) {
  return (
    <button onClick={onClick} disabled={!onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 13, padding: '15px 18px',
        background: active ? tintBg : P.white, borderRadius: 14, textAlign: 'left',
        border: `1.5px solid ${active ? tint : P.border}`, cursor: onClick ? 'pointer' : 'default',
        boxShadow: '0 1px 5px rgba(15,118,110,0.06)', fontFamily: 'inherit', minWidth: 0,
      }}>
      <span style={{ width: 38, height: 38, borderRadius: 11, background: tintBg, color: tint, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {icon}
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: '1.25rem', fontWeight: 800, color: P.ink, lineHeight: 1.15 }}>{value}</span>
        <span style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: P.muted, whiteSpace: 'nowrap' }}>{label}</span>
      </span>
    </button>
  );
}

// ── Skeleton ─────────────────────────────────────────────────────────────────
function RowSkeleton() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: `1px solid ${P.border}` }}>
      <div style={{ width: 44, height: 44, borderRadius: 12, background: P.border, animation: 'hrSk 1.4s infinite alternate' }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ height: 13, width: '30%', borderRadius: 6, background: P.border, animation: 'hrSk 1.4s infinite alternate' }} />
        <div style={{ height: 10, width: '50%', borderRadius: 6, background: P.border, animation: 'hrSk 1.4s infinite alternate' }} />
      </div>
    </div>
  );
}

// ── Roster row ───────────────────────────────────────────────────────────────
// HR's Employee Management access is read-only (write actions are ADMIN-only —
// see EmployeeController), so this row has no Edit/Archive icons anymore.
function RosterRow({ emp, onOpen }) {
  return (
    <div className="hrRow" onClick={onOpen}
      style={{
        display: 'flex', alignItems: 'center', gap: 14, padding: '13px 20px',
        borderBottom: `1px solid ${P.border}`, cursor: 'pointer', transition: 'background 0.12s',
      }}>
      <Avatar name={emp.name} />

      {/* Identity */}
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, color: P.ink, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{emp.name}</span>
          <span style={{ fontSize: '0.7rem', color: P.muted, fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>{emp.employeeId}</span>
        </div>
        <div style={{ fontSize: '0.76rem', color: P.muted, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {emp.email || '—'}
        </div>
      </div>

      {/* Role & Dept */}
      <div className="hrHideSm" style={{ flex: '0 1 200px', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap' }}>
          <span style={{ fontSize: '0.82rem', fontWeight: 600, color: P.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {emp.designation || emp.role || '—'}
          </span>
          {emp.department && (
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: P.tealDark, background: P.tealL, borderRadius: 6, padding: '1px 6px', flexShrink: 0 }}>
              {emp.department}
            </span>
          )}
        </div>
        <div style={{ fontSize: '0.72rem', color: P.muted, display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
          {emp.workLocation && (<><MapPin size={10} /> {emp.workLocation}</>)}
          {emp.employmentType && <span style={{ marginLeft: emp.workLocation ? 6 : 0 }}>{emp.employmentType}</span>}
        </div>
      </div>

      {/* Readiness */}
      <div className="hrHideSm" style={{ flex: '0 0 auto' }}>
        <ReadinessPill emp={emp} />
      </div>

      {/* Status + joined */}
      <div className="hrHideSm" style={{ flex: '0 0 120px' }}>
        <StatusDot status={emp.status} />
        <div style={{ fontSize: '0.7rem', color: P.muted, marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
          <CalendarDays size={10} /> {fmtDate(emp.joinDate)}
        </div>
      </div>

      {/* Actions — view only */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
        <ChevronRight size={15} color={P.muted} />
      </div>
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function HrEmployees() {
  const navigate = useNavigate();
  const { employees: contextEmployees, refreshEmployees, loading: contextLoading } = useCompanyData();

  const [drafts, setDrafts] = useState([]);
  const [view, setView] = useState('roster');           // 'roster' | 'draft'
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState('All');
  const [attentionOnly, setAttentionOnly] = useState(false);


  const employees = useMemo(() => contextEmployees || [], [contextEmployees]);
  const loading = contextLoading;

  const fetchDrafts = useCallback(async () => {
    try {
      const res = await api.get('/employees/deleted');
      setDrafts(res.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load the draft box — showing may be incomplete.');
    }
  }, []);

  useEffect(() => { refreshEmployees?.(); fetchDrafts(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, []);

  // ── Filtering ──────────────────────────────────────────────────────────────
  const departments = useMemo(
    () => ['All', ...new Set(employees.map(e => e.department).filter(Boolean))],
    [employees]
  );

  const source = view === 'roster' ? employees : drafts;

  const filtered = useMemo(() => source.filter(e => {
    const q = search.trim().toLowerCase();
    const matchQ = !q || [e.name, e.employeeId, e.email, e.designation, e.department, e.phone]
      .some(f => f && String(f).toLowerCase().includes(q));
    return matchQ
      && (deptFilter === 'All' || e.department === deptFilter)
      && (statusFilter === 'All' || e.status === statusFilter)
      && (employmentTypeFilter === 'All' || e.employmentType === employmentTypeFilter)
      && (!attentionOnly || payrollBlockers(e).length > 0);
  }), [source, search, deptFilter, statusFilter, employmentTypeFilter, attentionOnly]);

  // ── KPIs ───────────────────────────────────────────────────────────────────
  const attentionCount = employees.filter(e => payrollBlockers(e).length > 0).length;
  const readyCount = employees.length - attentionCount;

  // ── Actions ────────────────────────────────────────────────────────────────
  const exportExcel = async () => {
    const toastId = toast.loading('Generating export…');
    try {
      const response = await api.get('/employees/export', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      const d = new Date();
      link.href = url;
      link.setAttribute('download',
        `Employee_Export_${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Exported successfully', { id: toastId });
    } catch {
      toast.error('Export failed. Please try again.', { id: toastId });
    }
  };

  const clearFilters = () => { setSearch(''); setDeptFilter('All'); setStatusFilter('All'); setEmploymentTypeFilter('All'); setAttentionOnly(false); };
  const hasFilters = search || deptFilter !== 'All' || statusFilter !== 'All' || employmentTypeFilter !== 'All' || attentionOnly;

  return (
    <div style={{ padding: '28px 28px 44px', background: P.bg, minHeight: '100vh' }}>
      <style>{`
        @keyframes hrSk { from { opacity: 1 } to { opacity: 0.45 } }
        .hrRow:hover { background: ${P.tealL}; }
        .hrIconBtn { background: transparent; border: none; cursor: pointer; padding: 7px; border-radius: 8px; display: inline-flex; }
        .hrIconBtn:hover { background: rgba(15,118,110,0.09); }
        @media (max-width: 760px) { .hrHideSm { display: none !important; } }
      `}</style>

      {/* ── Header ─────────────────────────────────────── */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: P.tealL, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <HeartHandshake size={19} color={P.teal} />
            </div>
            <h1 style={{ margin: 0, fontSize: '1.55rem', fontWeight: 800, color: P.ink }}>People</h1>
          </div>
          <p style={{ margin: 0, color: P.muted, fontSize: '0.86rem', paddingLeft: 52 }}>
            {loading ? 'Loading…' : `${employees.length} on the roster · every record, its readiness, and its history`}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {/* Employee Management writes (add/import/edit/archive/restore) are ADMIN-only —
              HR's People directory is read-only, so only Export remains here. */}
          <button onClick={exportExcel}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 10, border: `1px solid ${P.border}`, background: P.white, color: P.ink, fontWeight: 600, fontSize: '0.83rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            <Download size={14} /> Export
          </button>
        </div>
      </motion.div>

      {/* ── KPI strip ──────────────────────────────────── */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06, duration: 0.35 }}
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12, marginBottom: 18 }}>
        <Kpi icon={<Users size={17} />} label="Headcount" value={loading ? '…' : employees.length} tint={P.teal} tintBg={P.tealL} />
        <Kpi icon={<Building2 size={17} />} label="Departments" value={loading ? '…' : Math.max(departments.length - 1, 0)} tint="#6D28D9" tintBg="#F3EEFF" />
        <Kpi icon={<ShieldCheck size={17} />} label="Payroll-ready" value={loading ? '…' : readyCount} tint={P.green} tintBg={P.greenL} />
        <Kpi icon={<ShieldAlert size={17} />} label="Needs attention" value={loading ? '…' : attentionCount}
          tint={P.amber} tintBg={P.amberL}
          onClick={() => setAttentionOnly(v => !v)} active={attentionOnly} />
      </motion.div>

      {/* ── Toolbar ────────────────────────────────────── */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.35 }}
        style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 460 }}>
          <Search size={14} color={P.muted} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
          <input
            value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search name, ID, email, role, phone…"
            style={{
              width: '100%', padding: '9px 32px 9px 34px', borderRadius: 11, boxSizing: 'border-box',
              border: `1.5px solid ${search ? P.teal : P.border}`, fontSize: '0.86rem',
              outline: 'none', background: P.white, transition: 'border-color 0.15s',
            }}
          />
          {search && (
            <button onClick={() => setSearch('')}
              style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', padding: 2, display: 'flex' }}>
              <X size={13} color={P.muted} />
            </button>
          )}
        </div>

        <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)}
          style={{ padding: '9px 13px', borderRadius: 11, border: `1.5px solid ${deptFilter !== 'All' ? P.teal : P.border}`, fontSize: '0.85rem', background: P.white, cursor: 'pointer', outline: 'none', minWidth: 140 }}>
          {departments.map(d => <option key={d} value={d}>{d === 'All' ? 'All departments' : d}</option>)}
        </select>

        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
          style={{ padding: '9px 13px', borderRadius: 11, border: `1.5px solid ${statusFilter !== 'All' ? P.teal : P.border}`, fontSize: '0.85rem', background: P.white, cursor: 'pointer', outline: 'none', minWidth: 120 }}>
          <option value="All">All status</option>
          {Object.keys(STATUS_DOT_COLOR).map(s => <option key={s} value={s}>{s}</option>)}
        </select>

        <select value={employmentTypeFilter} onChange={e => setEmploymentTypeFilter(e.target.value)}
          style={{ padding: '9px 13px', borderRadius: 11, border: `1.5px solid ${employmentTypeFilter !== 'All' ? P.teal : P.border}`, fontSize: '0.85rem', background: P.white, cursor: 'pointer', outline: 'none', minWidth: 120 }}>
          <option value="All">All types</option>
          {EMPLOYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>

        {hasFilters && (
          <button onClick={clearFilters}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '8px 13px', borderRadius: 11, border: `1px solid ${P.border}`, background: P.white, color: P.muted, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
            <X size={12} /> Clear
          </button>
        )}

        {/* Roster / Draft toggle */}
        <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4, background: '#E7EEEE', borderRadius: 12, padding: 4 }}>
          <button onClick={() => setView('roster')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 15px', borderRadius: 9,
              border: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, fontFamily: 'inherit',
              background: view === 'roster' ? P.white : 'transparent',
              color: view === 'roster' ? P.teal : P.muted,
              boxShadow: view === 'roster' ? '0 1px 6px rgba(15,118,110,0.15)' : 'none',
            }}>
            <Users size={13} /> Roster ({employees.length})
          </button>
          <button onClick={() => setView('draft')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 15px', borderRadius: 9,
              border: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, fontFamily: 'inherit',
              background: view === 'draft' ? P.white : 'transparent',
              color: view === 'draft' ? P.amber : P.muted,
              boxShadow: view === 'draft' ? '0 1px 6px rgba(237,123,47,0.16)' : 'none',
            }}>
            <Archive size={13} /> Draft box ({drafts.length})
          </button>
        </div>
      </motion.div>

      {/* ── Content ────────────────────────────────────── */}
      {loading ? (
        <div style={{ background: P.white, borderRadius: 16, border: `1px solid ${P.border}`, overflow: 'hidden' }}>
          {[1, 2, 3, 4, 5, 6].map(i => <RowSkeleton key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          style={{ background: P.white, borderRadius: 16, border: `1px solid ${P.border}`, textAlign: 'center', padding: '70px 24px', color: P.muted }}>
          <Users size={38} style={{ marginBottom: 12, opacity: 0.3 }} />
          <div style={{ fontSize: '1rem', fontWeight: 700, color: P.ink, marginBottom: 6 }}>
            {view === 'draft' ? 'Draft box is empty' : 'No one matches'}
          </div>
          <div style={{ fontSize: '0.85rem' }}>
            {view === 'draft'
              ? 'Employees moved out of the roster appear here for restore.'
              : hasFilters
                ? 'Try adjusting your search or filters.'
                : 'Use Add Employee at the top right to create the first record.'}
          </div>
        </motion.div>
      ) : view === 'roster' ? (
        // ── Active roster, unified list ──
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
          style={{ background: P.white, borderRadius: 16, border: `1px solid ${P.border}`, overflow: 'hidden', boxShadow: '0 2px 10px rgba(15,118,110,0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', background: '#F7FAFA', borderBottom: `1px solid ${P.border}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={14} color={P.teal} />
              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: P.tealDark, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {deptFilter === 'All' ? 'All Employees' : deptFilter}
              </span>
            </div>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: P.teal, background: P.tealL, borderRadius: 99, padding: '2px 10px' }}>
              {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
            </span>
          </div>
          {filtered.map(emp => (
            <RosterRow key={emp.id} emp={emp}
              onOpen={() => navigate(`/hr/employees/${emp.id}`)}
            />
          ))}
        </motion.div>
      ) : (
        // ── Draft box: view only (restore/permanent-delete are Admin-only) ──
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
          style={{ background: P.white, borderRadius: 16, border: `1px solid ${P.border}`, overflow: 'hidden' }}>
          <div style={{ padding: '11px 20px', background: P.amberL, borderBottom: `1px solid ${P.border}`, fontSize: '0.78rem', color: 'var(--color-warning-text)' }}>
            Records here are out of the active roster and skipped by payroll runs.
            Restoring and permanent deletion are Admin actions and aren't available in the HR portal.
          </div>
          {filtered.map(emp => (
            <div key={emp.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 20px', borderBottom: `1px solid ${P.border}` }}>
              <Avatar name={emp.name} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, color: P.ink, fontSize: '0.9rem' }}>{emp.name}</span>
                  <span style={{ fontSize: '0.7rem', color: P.muted, fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>{emp.employeeId}</span>
                </div>
                <div style={{ fontSize: '0.74rem', color: P.muted, marginTop: 2 }}>
                  {emp.department || '—'} · removed {fmtDate(emp.deletedAt)}{emp.deletedBy ? ` by ${emp.deletedBy}` : ''}
                </div>
              </div>
            </div>
          ))}
        </motion.div>
      )}

      {/* Result count */}
      {!loading && filtered.length > 0 && filtered.length !== source.length && (
        <div style={{ textAlign: 'center', marginTop: 20, fontSize: '0.8rem', color: P.muted }}>
          Showing {filtered.length} of {source.length}
        </div>
      )}
    </div>
  );
}
