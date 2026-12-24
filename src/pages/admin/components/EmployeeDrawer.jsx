import { formatCalendarDate } from '../../../utils/dateTime';
import React from 'react';
import SlideOutDrawer from '../../../components/ui/SlideOutDrawer';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';

const t = {
  surface: '#FFFFFF',
  border: '#E9ECEF',
  brand: '#1C3A6E',
  brandLight: 'var(--color-primary-light)',
  text1: 'var(--color-ink)',
  text2: 'var(--color-ink)',
  text3: 'var(--color-ink-muted)',
  text4: 'var(--color-ink-muted)',
  green: 'var(--color-success)',
  greenBg: 'var(--color-success-light)',
  red: 'var(--color-danger)',
  redBg: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)',
  amberBg: 'var(--color-warning-light)',
};

const fmtCurrency = (v) => v ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v) : '—';
const fmtDate = (v) => { try { return v ? formatCalendarDate(v, { day: '2-digit', month: 'short', year: 'numeric' }, 'en-IN') : '—'; } catch { return '—'; } };
const initials = (name) => (name || '?').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

// Clean labeled row used inside the drawer
const Row = ({ label, value }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
    <span style={{ fontSize: 10, fontWeight: 700, color: t.text4, textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</span>
    <span style={{ fontSize: 13, fontWeight: 600, color: value ? t.text1 : t.text4 }}>{value || '—'}</span>
  </div>
);

export default function EmployeeDrawer({ isOpen, onClose, employee, onEdit, basePath = '/admin/employees' }) {
  const { isMobile } = useBreakpoint();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  if (!employee) return null;

  // Draft Box always displays "Inactive" here too, matching the table row —
  // the real employment status (employee.status) stays untouched underneath
  // so Restore brings it back correctly (EmployeeService.softDeleteEmployee).
  // Real values the Edit-modal Status dropdown can write. 'Inactive' is
  // deliberately absent from that set — nothing in the app ever stores it.
  const status = employee.isDeleted ? 'Inactive' : (employee.status || 'Active');
  const statusColors = {
    'Active':        { bg: t.greenBg, color: t.green },
    'Probation':     { bg: t.amberBg, color: t.amber },
    'Notice Period': { bg: t.amberBg, color: t.amber },
    'On Leave':      { bg: t.amberBg, color: t.amber },
    'Terminated':    { bg: t.redBg,   color: t.red },
    'Absconded':     { bg: t.redBg,   color: t.red },
    'Deceased':      { bg: t.redBg,   color: t.red },
    'Inactive':      { bg: '#F1F5F9', color: t.text3 },
  };
  const sc = statusColors[status] || { bg: '#F1F5F9', color: t.text3 };
  const monthly = employee.salary ? Math.round(employee.salary) : null;
  const annual = employee.annualCtc || (employee.salary ? Math.round(employee.salary * 12) : null);

  const footer = (
    <>
      <button
        onClick={onClose}
        style={{ padding: '9px 18px', background: 'transparent', border: `1px solid ${t.border}`, borderRadius: 8, fontWeight: 600, color: t.text3, cursor: 'pointer', fontSize: 13 }}
        onMouseEnter={e => e.currentTarget.style.background = '#F8F9FA'}
        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
      >
        Close
      </button>
      <button
        onClick={() => { onClose(); navigate(`${basePath}/${employee.id}`); }}
        style={{ padding: '9px 18px', background: t.brand, border: 'none', borderRadius: 8, fontWeight: 700, color: '#fff', cursor: 'pointer', fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}
        onMouseEnter={e => e.currentTarget.style.opacity = '0.88'}
        onMouseLeave={e => e.currentTarget.style.opacity = '1'}
      >
        <span className="material-icons" style={{ fontSize: 15 }}>open_in_new</span>
        View Full Profile
      </button>
    </>
  );


  const headerBadge = (
    <span style={{ padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', background: sc.bg, color: sc.color, border: `1px solid ${sc.color}33` }}>
      {status.toUpperCase()}
    </span>
  );

  return (
    <SlideOutDrawer
      isOpen={isOpen}
      onClose={onClose}
      title={employee.name || 'Employee'}
      subtitle={[employee.designation || employee.role, employee.department].filter(Boolean).join(' · ') || 'No details'}
      width="400px"
      headerRight={headerBadge}
      footer={footer}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 0, marginTop: 20, fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }}>

        {/* Avatar + ID */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px 0 20px', borderBottom: `1px solid ${t.border}` }}>
          <div style={{
            width: 56, height: 56, flexShrink: 0, borderRadius: 12,
            background: t.brandLight, color: t.brand,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em',
          }}>
            {initials(employee.name)}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: t.text1 }}>{employee.name}</div>
            <div style={{ fontSize: 12, color: t.text3, fontWeight: 500, marginTop: 2 }}>{employee.employeeId || 'ID not set'}</div>
            <div style={{ fontSize: 12, color: t.text3, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{employee.email}</div>
          </div>
        </div>

        {/* Key details grid */}
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px 20px', padding: '20px 0', borderBottom: `1px solid ${t.border}` }}>
          <Row label="Department" value={employee.department} />
          <Row label="Location" value={employee.workLocation} />
          <Row label="Joined" value={fmtDate(employee.joinDate)} />
          <Row label="Reporting To" value={employee.reportingManager} />
        </div>

        {/* Compensation — the key data point, prominent but restrained */}
        <div style={{ padding: '20px 0', borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: t.text4, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>Monthly Compensation</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontSize: 28, fontWeight: 900, color: t.text1, letterSpacing: '-0.02em' }}>
              {monthly ? fmtCurrency(monthly) : '—'}
            </span>
            {monthly && <span style={{ fontSize: 12, color: t.text3, fontWeight: 500 }}>gross / month</span>}
          </div>
          {annual && (
            <div style={{ fontSize: 12, color: t.text4, marginTop: 3 }}>Annual CTC: {fmtCurrency(annual)}</div>
          )}
        </div>

        {/* Actions — Employee Management writes are ADMIN-only; HR is read-only here */}
        {isAdmin && (
        <div style={{ paddingTop: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: t.text4, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>Actions</div>

          {[
            { icon: 'edit', label: 'Edit Employee', action: () => { onClose(); onEdit && onEdit(employee); } },
          ].map((item, i) => (
            <button
              key={i}
              onClick={item.action}
              style={{
                display: 'flex', alignItems: 'center', gap: 12,
                width: '100%', padding: '11px 14px',
                background: '#FAFBFF', border: `1px solid ${t.border}`,
                borderRadius: 9, cursor: 'pointer', textAlign: 'left',
                fontSize: 13, fontWeight: 600, color: t.text2,
                transition: 'all .15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = t.brand + '55'; e.currentTarget.style.color = t.brand; e.currentTarget.style.background = t.brandLight; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = t.border; e.currentTarget.style.color = t.text2; e.currentTarget.style.background = '#FAFBFF'; }}
            >
              <span className="material-icons" style={{ fontSize: 17, color: 'inherit' }}>{item.icon}</span>
              {item.label}
              <span className="material-icons" style={{ fontSize: 14, color: t.text4, marginLeft: 'auto' }}>chevron_right</span>
            </button>
          ))}
        </div>
        )}

      </div>
    </SlideOutDrawer>
  );
}
