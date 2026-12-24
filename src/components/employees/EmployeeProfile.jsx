import { formatCalendarDate } from '../../utils/dateTime';
import { monthsLabel, probationLabel, dayText } from '../../utils/employmentPeriods';
import React, { useState, useEffect } from 'react';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { toast } from 'sonner';
import { useCompanyData } from '../../context/CompanyDataContext';
import { useAuth } from '../../context/AuthContext';

import EditEmployeeModal from './EditEmployeeModal';
import TaxRegimeOverrideModal from './TaxRegimeOverrideModal';
import SalaryStructureTable from './SalaryStructureTable';
import RegimeHistory from './RegimeHistory';
import IssuedDocuments from '../documents/IssuedDocuments';
import { regimeSinceLine } from './regimeHelpers';
import { annualCtcFor } from '../../utils/salaryStructure';

// ── Helpers ──────────────────────────────────────────────
const mask = (v, show = 4) => !v ? '—' : '•'.repeat(Math.max(0, String(v).length - show)) + String(v).slice(-show);
const maskAadhaar = (v) => !v ? '—' : `XXXX XXXX ${String(v).slice(-4)}`;
const maskPan = (v) => !v ? '—' : `${String(v).slice(0, 3)}XX${String(v).slice(-3)}`;
const fmtDate = (v) => { try { return v ? formatCalendarDate(v, { day: '2-digit', month: 'short', year: 'numeric' }, 'en-IN') : '—'; } catch { return '—'; } };
const fmtINR = (v) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '—';
const initials = (n) => (n || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const tenureText = (join) => {
  if (!join) return '—';
  const s = new Date(join), n = new Date();
  const m = (n.getFullYear() - s.getFullYear()) * 12 + (n.getMonth() - s.getMonth());
  // Future-dated joiners are legitimate (pre-onboarding), but subtracting a date
  // that hasn't happened rendered "-1y -4m". Say what's true instead.
  if (m < 0) return 'Not started';
  return `${Math.floor(m / 12)}y ${m % 12}m`;
};
/** Header phrasing: "4y 3m tenure" once started, "Joins 11 Nov 2026" before that. */
const tenureLabel = (join) => {
  const t = tenureText(join);
  return t === 'Not started' ? `Joins ${fmtDate(join)}` : `${t} tenure`;
};
/** Fields a payroll run genuinely needs. Missing PAN → no TDS deduction record or
 *  Form 16; missing bank details → no NEFT line in the bank file. The Add wizard
 *  now requires all four, but records created before that can still be incomplete. */
const payrollBlockers = (emp) => {
  const missing = [];
  if (!emp.panNumber) missing.push('PAN');
  if (!emp.bankName) missing.push('bank name');
  if (!emp.bankAccountNumber) missing.push('account number');
  if (!emp.ifscCode) missing.push('IFSC');
  return missing;
};
const ageText = (dob) => {
  if (!dob) return '—';
  const b = new Date(dob), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return `${a} years`;
};
const avatarColor = (name) => {
  // Concrete hex only — a var() here broke the gradient ("var(--x)dd" is invalid
  // CSS), leaving a white box with invisible white initials for some names.
  const colors = ['#1B6FC2', '#0F766E', '#7C2D12', '#1C3A6E', '#831843', '#B45309', '#6C5CE7'];
  const hash = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return colors[hash % colors.length];
};

// ── Small UI atoms ───────────────────────────────────────
const Field = ({ label, value, mono = false, copyable = false }) => {
  const [copied, setCopied] = useState(false);
  const doCopy = () => {
    if (!value || value === '—') return;
    navigator.clipboard.writeText(String(value));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, color: value && value !== '—' ? 'var(--color-ink)' : 'var(--color-ink-muted)', fontFamily: mono ? "'JetBrains Mono', ui-monospace, monospace" : 'inherit' }}>
        <span>{value || '—'}</span>
        {copyable && value && value !== '—' && (
          <button onClick={doCopy} title="Copy" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: copied ? 'var(--color-success)' : 'var(--color-ink-muted)', padding: 2, display: 'flex' }}>
            <span className="material-icons" style={{ fontSize: 14 }}>{copied ? 'check' : 'content_copy'}</span>
          </button>
        )}
      </div>
    </div>
  );
};

const SensitiveField = ({ label, value, revealed, onToggle, formatter, note }) => {
  const masked = !value ? '—' : (formatter ? formatter(value) : mask(value));
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, color: 'var(--color-ink)' }}>
        <span style={{ fontFamily: "'JetBrains Mono', ui-monospace, monospace" }}>{revealed ? (value || '—') : masked}</span>
        {value && (
          <button onClick={onToggle} title={revealed ? 'Hide' : 'Reveal'} style={{ border: 'none', background: revealed ? 'var(--color-warning-light)' : 'var(--color-primary-light)', color: revealed ? 'var(--color-warning-text)' : 'var(--color-primary)', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span className="material-icons" style={{ fontSize: 12 }}>{revealed ? 'visibility_off' : 'visibility'}</span>
            {revealed ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
      {note && <div style={{ fontSize: 10.5, color: 'var(--color-ink-muted)', marginTop: 3 }}>{note}</div>}
    </div>
  );
};

const Section = ({ title, icon, children, cols = 3 }) => {
  const { isMobile } = useBreakpoint();
  return (
  <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16, padding: '22px 26px', boxShadow: '0 2px 12px rgba(27,111,194,0.06)' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid #EEF1F6', paddingBottom: 14, marginBottom: 20 }}>
      <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--color-primary-light)', color: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span className="material-icons" style={{ fontSize: 17 }}>{icon}</span>
      </div>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-ink)', fontFamily: "'Space Grotesk', 'Inter', sans-serif", letterSpacing: '-0.01em' }}>{title}</h3>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : `repeat(${cols}, 1fr)`, gap: '18px 28px' }}>{children}</div>
  </div>
  );
};

const Pill = ({ text, color, bg }) => (
  <span style={{ padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', background: bg, color, border: `1px solid ${color}33`, textTransform: 'uppercase' }}>{text}</span>
);

const statusStyle = (status) => {
  const map = {
    Active: { color: 'var(--color-success-text)', bg: 'var(--color-success-light)' },
    Probation: { color: '#9A3412', bg: 'var(--color-warning-light)' },
    'Notice Period': { color: '#9F1239', bg: '#FFF1F2' },
    'On Leave': { color: 'var(--color-warning-text)', bg: 'var(--color-warning-light)' },
    Terminated: { color: 'var(--color-danger-text)', bg: 'var(--color-danger-light)' },
    Inactive: { color: 'var(--color-ink-muted)', bg: '#EEF1F6' },
    Deleted: { color: 'var(--color-danger-text)', bg: 'var(--color-danger-light)' },
  };
  return map[status] || { color: 'var(--color-ink-muted)', bg: '#EEF1F6' };
};

// ── Skeleton loader ──────────────────────────────────────
const Skeleton = () => (
  <div style={{ padding: '24px 32px', maxWidth: 1400, margin: '0 auto' }}>
    <div style={{ height: 110, background: 'var(--color-surface-sunken)', borderRadius: 16, marginBottom: 20, animation: 'pulse 1.5s infinite' }} />
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
      <div style={{ height: 140, background: 'var(--color-surface-sunken)', borderRadius: 16, animation: 'pulse 1.5s infinite' }} />
      <div style={{ height: 140, background: 'var(--color-surface-sunken)', borderRadius: 16, animation: 'pulse 1.5s infinite' }} />
    </div>
    <div style={{ height: 300, background: 'var(--color-surface-sunken)', borderRadius: 16, animation: 'pulse 1.5s infinite' }} />
    <style>{`@keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.6; } }`}</style>
  </div>
);

// ── Main ────────────────────────────────────────────────
const EmployeeProfile = ({ backPath = '/admin/employees' }) => {
  const { isMobile, isTablet } = useBreakpoint();
  const { id } = useParams();
  const navigate = useNavigate();
  const { refreshEmployees } = useCompanyData();
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase() === 'admin';
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const [reveal, setReveal] = useState({ ctc: false, gross: false, bank: false, aadhaar: false, pan: false });
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [unpaidNotice, setUnpaidNotice] = useState(null);   // why a leaver cannot be moved yet, once the server says so
  const [resendOpen, setResendOpen] = useState(false);
  const [resending, setResending] = useState(false);
  // Set only when the credentials mail bounced — holds the temp password so the
  // admin can hand it over manually (mirrors the create-employee fallback).
  const [resendFallback, setResendFallback] = useState(null);
  const [regimeStatus, setRegimeStatus] = useState(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [showRegimeHistory, setShowRegimeHistory] = useState(false);

  // Tax-declaration endpoints key by the business employeeId (e.g. "EMP-DEMO"),
  // not the numeric route :id — must wait for the employee record to load first.
  const fetchRegimeStatus = async (empId) => {
    if (!empId) return;
    try {
      const res = await api.get(`/tax-declaration/${empId}/regime-status`);
      setRegimeStatus(res.data);
    } catch { /* non-critical — badge just stays hidden */ }
  };

  // Soft delete (never hard-deletes payroll history) → back to the list. As on the employee list, someone who has left and
  // has not been paid for their last pay run is not moved: the server answers 409 with why, and "Move anyway" confirms it.
  const closeDelete = () => { setDeleteOpen(false); setUnpaidNotice(null); };

  const handleDelete = async (confirmUnpaid = false) => {
    setDeleting(true);
    try {
      await api.delete(`/employees/${id}`, confirmUnpaid ? { params: { confirmUnpaid: true } } : undefined);
      await refreshEmployees?.();   // list context is per-login — sync it NOW
      toast.success(`${employee?.name || 'Employee'} removed. Past payroll records are kept.`);
      navigate(backPath);
    } catch (err) {
      setDeleting(false);
      if (err.response?.status === 409 && !confirmUnpaid) {
        setUnpaidNotice(err.response.data?.message || 'They have not been paid for their last pay run.');
        return;
      }
      toast.error(err.response?.data?.message || 'Delete failed.');
    }
  };

  // Reset & resend login credentials. A reset, not a re-send: the old temp
  // password only exists as a hash server-side, so a fresh one is issued and
  // mailed. If the mail bounces, the server returns the temp password once and
  // the dialog switches to manual-handover mode instead of closing.
  const handleResendCredentials = async () => {
    setResending(true);
    try {
      const res = await api.post(`/employees/${id}/reset-credentials`);
      const { mailSent, message, tempPassword, username } = res.data || {};
      if (mailSent) {
        toast.success(message || 'New temporary credentials emailed.');
        setResendOpen(false);
      } else {
        setResendFallback({ username, tempPassword, message });
        toast.error('Credentials were reset, but the email failed — hand them over manually.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reset credentials.');
    } finally {
      setResending(false);
    }
  };

  const fetchEmployee = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/employees/${id}`);
      setEmployee(res.data);
      fetchRegimeStatus(res.data?.employeeId);
    } catch {
      toast.error('Could not load employee');
    } finally {
      setLoading(false);
    }
  };

  // fetchEmployee is re-created every render; the fetch must run only when the employee id changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchEmployee(); }, [id]);

  // A refused save is thrown to the form, which shows the server's reason and stays open.
  const handleUpdate = async (updated) => {
    const res = await api.put(`/employees/${id}`, updated);
    setEmployee(res.data);
    setEditOpen(false);
    refreshEmployees?.();   // keep the list context in sync with this edit
  };

  if (loading) return <Skeleton />;
  if (!employee) {
    return (
      <div style={{ padding: 80, textAlign: 'center' }}>
        <span className="material-icons" style={{ fontSize: 56, color: 'var(--color-hairline)' }}>person_off</span>
        <h2 style={{ fontSize: 18, color: 'var(--color-ink)', marginTop: 16 }}>Employee not found</h2>
        <button onClick={() => navigate(backPath)} style={{ marginTop: 16, padding: '10px 20px', background: '#1C3A6E', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>Back to Employees</button>
      </div>
    );
  }

  const e = employee;
  const status = statusStyle(e.status || 'Active');
  const avatarBg = avatarColor(e.name);
  const blockers = payrollBlockers(e);


  const tabs = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'personal', label: 'Personal', icon: 'person' },
    { id: 'employment', label: 'Employment', icon: 'work' },
    { id: 'compensation', label: 'Compensation', icon: 'payments' },
    { id: 'compliance', label: 'Compliance & Banking', icon: 'verified_user' },
  ];

  return (
    <div style={{ padding: '24px 32px', maxWidth: 1400, margin: '0 auto', fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }}>

      {/* ───── Back — a lightweight page-nav link, not a header action ───── */}
      <button onClick={() => navigate(backPath)} title="Back to Employees"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 2px', marginBottom: 12, background: 'transparent', color: 'var(--color-ink-muted)', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
        <span className="material-icons" style={{ fontSize: 16 }}>arrow_back</span> Back to Employees
      </button>

      {/* ───── Header card — identity on the left, actions on the right ───── */}
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16, padding: '24px 28px', marginBottom: 18, boxShadow: '0 2px 12px rgba(27,111,194,0.06)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 22, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22, minWidth: 0 }}>
            <div style={{ width: 84, height: 84, flexShrink: 0, borderRadius: 16, background: `linear-gradient(135deg, ${avatarBg} 0%, ${avatarBg}dd 100%)`, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
              {initials(e.name)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4, flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: 'var(--color-ink)', letterSpacing: '-0.02em', fontFamily: "'Space Grotesk', 'Inter', sans-serif" }}>{e.name}</h1>
                <Pill text={e.status || 'Active'} color={status.color} bg={status.bg} />
              </div>
              <div style={{ fontSize: 14, color: 'var(--color-ink-muted)', fontWeight: 500, marginBottom: 8 }}>{e.designation || e.role} · {e.department}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12, color: 'var(--color-ink-muted)' }}>
                <span><span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom', marginRight: 4 }}>badge</span>{e.employeeId}</span>
                <span><span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom', marginRight: 4 }}>mail</span>{e.email}</span>
                <span><span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom', marginRight: 4 }}>schedule</span>{tenureLabel(e.joinDate)}</span>
                {e.workState && <span><span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom', marginRight: 4 }}>location_on</span>{e.workState}</span>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
            <button onClick={() => setEditOpen(true)} style={{ padding: '9px 20px', background: 'var(--color-primary)', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="material-icons" style={{ fontSize: 15 }}>edit</span> Edit
            </button>
            {e.status !== 'Deleted' && !e.isDeleted && e.email && (
              <button onClick={() => { setResendFallback(null); setResendOpen(true); }} title="Issue a new temporary password and email it"
                style={{ padding: '9px 18px', background: 'var(--color-surface)', color: 'var(--color-ink)', border: '1px solid var(--color-hairline)', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="material-icons" style={{ fontSize: 15 }}>forward_to_inbox</span> Resend Credentials
              </button>
            )}
            {e.status !== 'Deleted' && !e.isDeleted && (
              <button onClick={() => setDeleteOpen(true)} style={{ padding: '9px 18px', background: 'var(--color-surface)', color: 'var(--color-danger)', border: '1px solid var(--color-danger)', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="material-icons" style={{ fontSize: 15 }}>delete</span> Delete
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ───── Payroll readiness ─────
          Incomplete statutory/bank data used to be invisible until a bank file or
          TDS report silently skipped the employee. Surface it where the record is,
          with the fix one click away. */}
      {blockers.length > 0 && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
          background: 'var(--color-warning-light)', border: '1px solid var(--color-brand-amber)',
          borderRadius: 16, padding: '16px 22px', marginBottom: 18, flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <span className="material-icons" style={{ fontSize: 24, color: 'var(--color-warning-text)', flexShrink: 0 }}>error_outline</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-warning-text)' }}>Not ready for payroll</div>
              <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 3, lineHeight: 1.5 }}>
                Missing {blockers.join(', ')}.
                {(!e.bankAccountNumber || !e.ifscCode || !e.bankName) && ' This employee cannot be included in a NEFT bank file.'}
                {!e.panNumber && ' Without a PAN there is no TDS reporting or Form 16.'}
              </div>
            </div>
          </div>
          <button onClick={() => setEditOpen(true)}
            style={{ padding: '9px 18px', background: 'var(--color-warning-text)', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>
            Complete details
          </button>
        </div>
      )}

      {/* ───── Quick stat cards ───── */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 22 }}>

        {/* Employment Vitals — equal light weight */}
        <div style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-hairline)',
          borderLeft: '3px solid var(--color-primary)',
          borderRadius: 16,
          padding: '20px 24px',
          boxShadow: '0 2px 12px rgba(27,111,194,0.06)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <span className="material-icons" style={{ fontSize: 16, color: 'var(--color-primary)' }}>badge</span>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Employment Vitals</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px 20px' }}>
            <Field label="Employment Type" value={e.employmentType || '—'} />
            <Field label="Work State" value={e.workState || '—'} />
            <Field label="Reporting Manager" value={e.reportingManager || '—'} />
            <Field label="Tax Regime" value={e.taxRegime === 'OLD_REGIME' ? 'Old' : 'New'} />
          </div>
        </div>

        {/* Compensation — equal weight, blue accent, colored numbers */}
        <div style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-hairline)',
          borderLeft: '3px solid var(--color-brand-amber)',
          borderRadius: 16,
          padding: '20px 24px',
          boxShadow: '0 2px 12px rgba(27,111,194,0.06)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
            <span className="material-icons" style={{ fontSize: 16, color: 'var(--color-warning-text)' }}>payments</span>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-warning-text)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Compensation</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : (isTablet ? '1fr 1fr' : '1fr 1fr 1fr'), gap: '16px 20px' }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 5 }}>Annual CTC</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 16, fontWeight: 800, color: 'var(--color-ink)' }}>
                {reveal.ctc ? (
                  <span style={{ color: 'var(--color-primary-hover)', fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontVariantNumeric: 'tabular-nums' }}>{fmtINR(e.annualCtc)}</span>
                ) : (
                  <span style={{ color: 'var(--color-ink-muted)', letterSpacing: '0.04em' }}>₹ • • • • • • •</span>
                )}
                {e.annualCtc && (
                  <button onClick={() => setReveal(r => ({ ...r, ctc: !r.ctc }))} style={{ border: 'none', background: reveal.ctc ? 'var(--color-warning-light)' : 'var(--color-primary-light)', color: reveal.ctc ? 'var(--color-warning-text)' : 'var(--color-primary)', padding: '2px 5px', borderRadius: 4, cursor: 'pointer', display: 'flex' }}>
                    <span className="material-icons" style={{ fontSize: 12 }}>{reveal.ctc ? 'visibility_off' : 'visibility'}</span>
                  </button>
                )}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 5 }}>Monthly Gross</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 16, fontWeight: 800, color: 'var(--color-ink)' }}>
                {reveal.gross ? (
                  <span style={{ color: 'var(--color-primary-hover)', fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontVariantNumeric: 'tabular-nums' }}>{fmtINR(e.salary)}</span>
                ) : (
                  <span style={{ color: 'var(--color-ink-muted)', letterSpacing: '0.04em' }}>₹ • • • • •</span>
                )}
                {e.salary && (
                  <button onClick={() => setReveal(r => ({ ...r, gross: !r.gross }))} style={{ border: 'none', background: reveal.gross ? 'var(--color-warning-light)' : 'var(--color-primary-light)', color: reveal.gross ? 'var(--color-warning-text)' : 'var(--color-primary)', padding: '2px 5px', borderRadius: 4, cursor: 'pointer', display: 'flex' }}>
                    <span className="material-icons" style={{ fontSize: 12 }}>{reveal.gross ? 'visibility_off' : 'visibility'}</span>
                  </button>
                )}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 5 }}>Variable Pay</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-primary-hover)', fontFamily: "'JetBrains Mono', ui-monospace, monospace", fontVariantNumeric: 'tabular-nums' }}>{e.variablePayPct ? `${e.variablePayPct}%` : '—'}</div>
            </div>
          </div>
        </div>

      </div>

      {/* ───── Tabs ───── */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 18, borderBottom: '1px solid var(--color-hairline)' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              padding: '12px 20px', background: 'transparent', border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: tab === t.id ? 700 : 600,
              color: tab === t.id ? 'var(--color-primary)' : 'var(--color-ink-muted)',
              borderBottom: tab === t.id ? '2px solid var(--color-primary)' : '2px solid transparent',
              marginBottom: -1, display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <span className="material-icons" style={{ fontSize: 16 }}>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* ───── Tab content ───── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {tab === 'overview' && (
          <>
            <Section title="Contact Information" icon="contact_mail" cols={2}>
              <Field label="Email" value={e.email} copyable />
              <Field label="Phone" value={e.phone} copyable />
              <Field label="Address" value={e.address} />
            </Section>
            <Section title="Work At-A-Glance" icon="work_history" cols={3}>
              <Field label="Employee ID" value={e.employeeId} copyable />
              <Field label="Department" value={e.department} />
              <Field label="Designation" value={e.designation || e.role} />
              <Field label="Join Date" value={fmtDate(e.joinDate)} />
              <Field label="Work Location" value={e.workLocation} />
              <Field label="Reporting Manager" value={e.reportingManager} />
            </Section>
            <Section title="Emergency Contact" icon="emergency" cols={3}>
              <Field label="Contact Name" value={e.emergencyContactName || (e.emergencyContact && /^[A-Za-z ]+$/.test(e.emergencyContact) ? e.emergencyContact : null)} />
              <Field label="Contact Phone" value={e.emergencyContactPhone || (e.emergencyContact && /^[0-9]+$/.test(e.emergencyContact) && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(e.emergencyContact) ? e.emergencyContact : null)} copyable />
              <Field label="Relationship" value={e.relationship} />
            </Section>
          </>
        )}

        {tab === 'personal' && (
          <Section title="Personal Details" icon="person" cols={3}>
            <Field label="First Name" value={e.firstName || e.name} />
            <Field label="Last Name" value={e.lastName} />
            <Field label="Date of Birth" value={fmtDate(e.dateOfBirth)} />
            <Field label="Age" value={ageText(e.dateOfBirth)} />
            <Field label="Gender" value={e.gender} />
            <Field label="Marital Status" value={e.maritalStatus} />
            <Field label="Nationality" value={e.nationality || 'Indian'} />
            <Field label="Blood Group" value={e.bloodGroup} />
          </Section>
        )}

        {tab === 'employment' && (
          <Section title="Employment Details" icon="work" cols={3}>
            <Field label="Employee ID" value={e.employeeId} />
            <Field label="Department" value={e.department} />
            <Field label="Designation" value={e.designation || e.role} />
            <Field label="Employment Type" value={e.employmentType} />
            <Field label="Date of Joining" value={fmtDate(e.joinDate)} />
            {e.internshipMonths != null && (
              <Field label="Internship" value={`${monthsLabel(e.internshipMonths)}${e.internshipEndDate ? ` · ends ${dayText(e.internshipEndDate)}` : ''}`} />
            )}
            {e.probationMonths != null && <Field label="Probation Period" value={probationLabel(e.probationMonths)} />}
            <Field label="Probation End Date" value={e.probationEndDate ? fmtDate(e.probationEndDate) : (e.internshipMonths != null ? 'Not recorded' : fmtDate(e.probationEndDate))} />
            <Field label="Tenure" value={tenureText(e.joinDate)} />
            <Field label="Status" value={e.status} />
            <Field label="Reporting Manager" value={e.reportingManager} />
            <Field label="Work State" value={e.workState} />
            <Field label="Work Location" value={e.workLocation} />
          </Section>
        )}

        {tab === 'compensation' && (
          <>
            <Section title="Compensation Master Data" icon="payments" cols={2}>
              <SensitiveField label="Monthly Gross" value={e.salary} revealed={reveal.gross} onToggle={() => setReveal(r => ({ ...r, gross: !r.gross }))} formatter={(v) => `₹${'•'.repeat(String(v).length)}`} />
              <SensitiveField label="Annual CTC" value={e.annualCtc || annualCtcFor(e.salary) || null} revealed={reveal.ctc} onToggle={() => setReveal(r => ({ ...r, ctc: !r.ctc }))} formatter={(v) => `₹${'•'.repeat(String(v).length)}`} note="As configured in employee salary details." />
              <div>
                <Field label="Tax Regime" value={e.taxRegime === 'OLD_REGIME' ? 'Old' : 'New'} />
                {regimeStatus && (
                  <div data-testid="regime-since" style={{ fontSize: 11.5, color: 'var(--color-ink-muted)', marginTop: 4 }}>
                    {regimeSinceLine(regimeStatus.history, regimeStatus.regime, 'No switch on record — as set up with the profile')}
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6 }}>
                  <button
                    data-testid="regime-history-toggle"
                    onClick={() => setShowRegimeHistory(v => !v)}
                    aria-expanded={showRegimeHistory}
                    style={{
                      fontSize: 11, fontWeight: 700, color: 'var(--color-primary-hover)',
                      background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                      textDecoration: 'underline',
                    }}
                  >
                    {showRegimeHistory ? 'Hide history' : 'Regime history'}
                  </button>
                  {isAdmin && (
                    <button
                      onClick={() => setOverrideOpen(true)}
                      style={{
                        fontSize: 11, fontWeight: 700, color: 'var(--color-primary-hover)',
                        background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                        textDecoration: 'underline',
                      }}
                    >
                      Override
                    </button>
                  )}
                </div>
                {showRegimeHistory && (
                  <div style={{ marginTop: 8 }}>
                    <RegimeHistory history={regimeStatus?.history} />
                  </div>
                )}
              </div>
              <Field label="Variable Pay %" value={e.variablePayPct ? `${e.variablePayPct}%` : '—'} />
            </Section>

            <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16, padding: '22px 26px', boxShadow: '0 2px 12px rgba(27,111,194,0.06)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #EEF1F6', paddingBottom: 14, marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--color-primary-light)', color: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <span className="material-icons" style={{ fontSize: 17 }}>request_quote</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-ink)', fontFamily: "'Space Grotesk', 'Inter', sans-serif", letterSpacing: '-0.01em' }}>Salary Structure</h3>
                </div>
                {e.salary && (
                  <button onClick={() => setReveal(r => ({ ...r, gross: !r.gross }))} style={{ border: 'none', background: reveal.gross ? 'var(--color-warning-light)' : 'var(--color-primary-light)', color: reveal.gross ? 'var(--color-warning-text)' : 'var(--color-primary)', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span className="material-icons" style={{ fontSize: 12 }}>{reveal.gross ? 'visibility_off' : 'visibility'}</span>
                    {reveal.gross ? 'Hide' : 'Show'}
                  </button>
                )}
              </div>
              {!e.salary ? (
                <div style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>Monthly Gross not set.</div>
              ) : reveal.gross ? (
                <SalaryStructureTable monthlyGross={e.salary} />
              ) : (
                <div style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>Hidden — click Show to reveal the Basic/HRA/PF breakdown and Gross CTC.</div>
              )}
            </div>

            <div style={{ background: 'var(--color-primary-light)', border: '1px solid #CDE2F6', borderRadius: 16, padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: '#D7E8FA', color: 'var(--color-primary-hover)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span className="material-icons" style={{ fontSize: 22 }}>receipt_long</span>
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-ink)' }}>Looking for the salary breakdown?</div>
                  <div style={{ fontSize: 12, color: 'var(--color-ink-muted)', marginTop: 2 }}>Component-wise breakdown (Basic, HRA, PF, PT, Net) lives on the Payroll page where actual payslips are generated.</div>
                </div>
              </div>
              <button
                onClick={() => navigate('/admin/payroll')}
                style={{ padding: '10px 18px', background: 'var(--color-primary-hover)', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
              >
                View Payslips
                <span className="material-icons" style={{ fontSize: 16 }}>arrow_forward</span>
              </button>
            </div>
          </>
        )}

        {tab === 'compliance' && (
          <>
            <Section title="Statutory IDs" icon="verified_user" cols={2}>
              <SensitiveField label="Aadhaar Number" value={e.aadhaarNumber} revealed={reveal.aadhaar} onToggle={() => setReveal(r => ({ ...r, aadhaar: !r.aadhaar }))} formatter={maskAadhaar} />
              <SensitiveField label="PAN Number" value={e.panNumber} revealed={reveal.pan} onToggle={() => setReveal(r => ({ ...r, pan: !r.pan }))} formatter={maskPan} />
              <Field label="UAN" value={e.uan} mono />
              <Field label="PF Account Number" value={e.pfNumber} mono />
              <Field label="ESI Number" value={e.esiNumber || 'Not Applicable'} mono />
            </Section>
            <Section title="Bank Details" icon="account_balance" cols={2}>
              <Field label="Bank Name" value={e.bankName} />
              <SensitiveField label="Account Number" value={e.bankAccountNumber} revealed={reveal.bank} onToggle={() => setReveal(r => ({ ...r, bank: !r.bank }))} formatter={(v) => mask(v, 4)} />
              <Field label="IFSC Code" value={e.ifscCode} mono />
              {/* Only meaningful alongside an actual account — rendering the "Savings"
                  default on a record with no bank details reads as entered data. */}
              <Field label="Account Type" value={e.bankAccountNumber ? (e.accountType || 'Savings') : '—'} />
            </Section>
          </>
        )}

      </div>

      {/* Delete confirmation */}
      {deleteOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
          <div style={{ background: 'var(--color-surface)', borderRadius: 16, padding: 28, width: '100%', maxWidth: 440, boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: 'var(--color-ink)' }}>
              Remove {e.name}?
            </h3>
            {unpaidNotice ? (
              <p role="alert" style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--color-danger-text)', lineHeight: 1.6 }}>
                {unpaidNotice}
              </p>
            ) : (
              <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
                {e.name} ({e.employeeId}) will be removed from the active employee list and from
                future payroll runs. Past payroll records and payslips are <strong>kept</strong> for
                compliance — this does not erase history.
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button onClick={closeDelete} disabled={deleting}
                style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid var(--color-hairline)', background: 'var(--color-surface)', color: 'var(--color-ink-muted)', fontWeight: 600, fontSize: 13, cursor: deleting ? 'not-allowed' : 'pointer' }}>
                {unpaidNotice ? 'Keep them' : 'Cancel'}
              </button>
              <button onClick={() => handleDelete(Boolean(unpaidNotice))} disabled={deleting}
                style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: 'var(--color-danger)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: deleting ? 'wait' : 'pointer' }}>
                {deleting ? 'Removing…' : unpaidNotice ? 'Move anyway' : 'Yes, Remove Employee'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resend credentials — confirm, then (only if the mail bounced) manual handover */}
      {resendOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
          <div style={{ background: 'var(--color-surface)', borderRadius: 16, padding: 28, width: '100%', maxWidth: 460, boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            {!resendFallback ? (
              <>
                <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: 'var(--color-ink)' }}>
                  Resend login credentials to {e.name}?
                </h3>
                <p style={{ margin: '0 0 18px', fontSize: 14, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
                  A <strong>new temporary password</strong> will be issued and emailed to{' '}
                  <strong>{e.email}</strong>. Their current password stops working immediately,
                  and they must set their own password at next login.
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button onClick={() => setResendOpen(false)} disabled={resending}
                    style={{ padding: '9px 20px', borderRadius: 8, border: '1px solid var(--color-hairline)', background: 'var(--color-surface)', color: 'var(--color-ink-muted)', fontWeight: 600, fontSize: 13, cursor: resending ? 'not-allowed' : 'pointer' }}>
                    Cancel
                  </button>
                  <button onClick={handleResendCredentials} disabled={resending}
                    style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: 'var(--color-primary)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: resending ? 'wait' : 'pointer' }}>
                    {resending ? 'Sending…' : 'Reset & Email Credentials'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 800, color: 'var(--color-ink)' }}>
                  Email failed — hand these over directly
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: 14, color: 'var(--color-ink-muted)', lineHeight: 1.6 }}>
                  {resendFallback.message || 'The credentials were reset, but the email could not be delivered.'}
                </p>
                <div style={{ background: 'var(--color-canvas)', border: '1px solid var(--color-hairline)', borderRadius: 10, padding: '12px 16px', marginBottom: 16, fontSize: 13 }}>
                  <div style={{ marginBottom: 6 }}><span style={{ color: 'var(--color-ink-muted)' }}>Username:&nbsp;</span><strong>{resendFallback.username}</strong></div>
                  <div><span style={{ color: 'var(--color-ink-muted)' }}>Temporary password:&nbsp;</span><strong style={{ fontFamily: 'Consolas, monospace' }}>{resendFallback.tempPassword}</strong></div>
                </div>
                <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--color-ink-muted)' }}>
                  Shown once — it is not stored anywhere and cannot be retrieved again.
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button onClick={() => { setResendOpen(false); setResendFallback(null); }}
                    style={{ padding: '9px 22px', borderRadius: 8, border: 'none', background: 'var(--color-primary)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                    Done
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Edit modal */}
      {editOpen && (
        <EditEmployeeModal
          isOpen={editOpen}
          employee={employee}
          onClose={() => setEditOpen(false)}
          onUpdate={handleUpdate}
        />
      )}

      {isAdmin && employee.employeeId && <IssuedDocuments employeeId={employee.employeeId} />}

      {/* Tax regime override (HR/Admin correction path) */}
      {overrideOpen && (
        <TaxRegimeOverrideModal
          employeeId={employee.employeeId}
          currentRegime={employee.taxRegime}
          onClose={() => setOverrideOpen(false)}
          onSaved={(regime) => {
            setEmployee(prev => ({ ...prev, taxRegime: regime }));
            fetchRegimeStatus(employee.employeeId);
          }}
        />
      )}
    </div>
  );
};

export default EmployeeProfile;
