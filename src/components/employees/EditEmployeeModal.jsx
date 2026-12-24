import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import SalaryStructureTable from './SalaryStructureTable';
import TerminationPreviewModal from './TerminationPreviewModal';
import { EMPLOYEE_STATUSES, carriesLastWorkingDay, hasLeft, terminationChanges } from '../../utils/employeeExit';
import api from '../../services/api';
import { managerLabel, resolveManager } from '../../utils/reportingManagers';
import { annualCtcFor, ctcOptions, monthlyGrossForCtc } from '../../utils/salaryStructure';
import { useSalaryPolicy } from '../../utils/salaryPolicy';
import { INTERNSHIP_MONTHS, PROBATION_MONTHS, dayText, endOfPeriod, isIntern, monthsLabel, probationLabel, probationLengthOf } from '../../utils/employmentPeriods';
import { useAuth } from '../../context/AuthContext';
import { ifscExample } from '../../utils/bankIfsc';
import {
    validateName, validatePhone, validateDesignation, validatePan, validateAadhaar,
    validateBankName, validateBankAccount, validateIfsc, validateUan, validateEsi,
    validatePfNumber, validateEmergencyContactName, validateEmergencyContactPhone,
    validateAddress, validateCtcAgainstGross, validateNotOwnReportingManager, fullNameOf, NAME_MAX,
    validateDateOfBirth, validateJoinDate,
    sanitizeName, sanitizePhone, sanitizeDesignation, sanitizePan, sanitizeAadhaar,
    sanitizeBankAccount, sanitizeIfsc, sanitizeUan, sanitizeEsi, sanitizePfNumber,
    sanitizeBankName, sanitizeAddress, collapseSpaces, dateMinISO, joinDateMaxISO, dobMaxISO,
    BLOOD_GROUPS,
} from '../../utils/employeeValidation';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Karnataka', 'Tamil Nadu', 'Telangana', 'Maharashtra',
  'Kerala', 'West Bengal', 'Gujarat', 'Delhi', 'Haryana', 'Punjab',
  'Rajasthan', 'Uttar Pradesh', 'Madhya Pradesh', 'Odisha', 'Other',
];

const DEPARTMENTS = ['Engineering', 'Sales', 'Marketing', 'Human Resources', 'Finance', 'Operations', 'Design', 'Product', 'Legal', 'Support', 'Management'];

// ── Inline style factories ────────────────────────────────
const s = {
  overlay: {
    position: 'fixed', inset: 0, background: 'rgba(12,28,54,0.55)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 9999, padding: '1.5rem', backdropFilter: 'blur(2px)',
  },
  box: {
    position: 'relative', background: 'var(--color-surface)', borderRadius: 16,
    width: '100%', maxWidth: 960, maxHeight: '92vh',
    display: 'flex', flexDirection: 'column', overflow: 'hidden',
    boxShadow: '0 25px 80px rgba(12, 28, 54, 0.3)',
  },
  topBar: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '20px 28px', background: 'var(--color-sidebar)',
    flexShrink: 0,
  },
  title: { fontSize: 17, fontWeight: 700, color: '#FFFFFF', margin: 0, fontFamily: "'Space Grotesk', 'Inter', sans-serif", letterSpacing: '-0.01em' },
  closeBtn: {
    background: 'rgba(255, 255, 255, 0.08)', border: '1px solid rgba(255, 255, 255, 0.15)',
    color: 'rgba(255, 255, 255, 0.8)', cursor: 'pointer', padding: 7,
    borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  gradientLine: {
    height: 3,
    background: 'linear-gradient(135deg, var(--color-primary) 0%, var(--color-brand-amber) 100%)',
    flexShrink: 0,
  },
  body: { flex: 1, overflowY: 'auto', background: 'var(--color-surface-page)', padding: '20px 24px' },
  accordionBlock: {
    background: 'var(--color-surface)', borderRadius: 12, border: '1px solid var(--color-hairline)',
    overflow: 'hidden', marginBottom: 12, boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
  },
  accordionHeader: (expanded, accent) => ({
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '14px 20px', cursor: 'pointer', userSelect: 'none',
    background: expanded ? `${accent}10` : '#FFFFFF',
    borderLeft: `3px solid ${accent}`,
    transition: 'background 0.15s',
  }),
  accordionTitle: { display: 'flex', alignItems: 'center', gap: 10 },
  accordionLabel: (accent) => ({
    fontSize: 12, fontWeight: 700, color: accent, textTransform: 'uppercase',
    letterSpacing: '0.08em', margin: 0,
  }),
  accordionDescription: { fontSize: 11, color: 'var(--color-ink-muted)', marginLeft: 4, fontWeight: 500 },
  accordionBody: {
    padding: '20px 24px', borderTop: '1px solid #EEF1F6',
    display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px 20px',
  },
  field: { display: 'flex', flexDirection: 'column', gap: 5 },
  label: {
    fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)',
    textTransform: 'uppercase', letterSpacing: '0.07em',
    display: 'flex', alignItems: 'center', gap: 5,
  },
  lockBadge: {
    background: 'var(--color-surface-sunken)', color: 'var(--color-ink-muted)', padding: '1px 6px',
    borderRadius: 4, fontSize: 9, fontWeight: 700,
    display: 'inline-flex', alignItems: 'center', gap: 3,
  },
  input: (locked, error) => ({
    padding: '10px 12px',
    background: locked ? '#EEF1F6' : '#FFFFFF',
    border: `1.5px solid ${error ? 'var(--color-danger)' : 'var(--color-hairline)'}`,
    borderRadius: 9, color: locked ? 'var(--color-ink-muted)' : 'var(--color-ink)',
    fontSize: 13.5, fontWeight: 500, fontFamily: 'inherit',
    cursor: locked ? 'not-allowed' : 'text',
    transition: 'border-color 0.15s, box-shadow 0.15s',
    outline: 'none',
  }),
  select: (error, locked) => ({
    padding: '10px 12px', background: locked ? '#EEF1F6' : 'var(--color-surface)',
    border: `1.5px solid ${error ? 'var(--color-danger)' : 'var(--color-hairline)'}`,
    borderRadius: 9, color: locked ? 'var(--color-ink-muted)' : 'var(--color-ink)', fontSize: 13.5, fontWeight: 500,
    fontFamily: 'inherit', cursor: locked ? 'not-allowed' : 'pointer', outline: 'none',
  }),
  textarea: {
    padding: '10px 12px', background: 'var(--color-surface)',
    border: '1.5px solid var(--color-hairline)', borderRadius: 9,
    color: 'var(--color-ink)', fontSize: 13.5, fontFamily: 'inherit',
    resize: 'vertical', minHeight: 60, outline: 'none',
  },
  error: { fontSize: 11, color: 'var(--color-danger)', fontWeight: 600 },
  hint: { fontSize: 10, color: 'var(--color-ink-muted)', fontWeight: 500 },
  sensitiveWrapper: { position: 'relative', display: 'flex', gap: 8 },
  revealBtn: (revealed) => ({
    border: 'none',
    background: revealed ? 'var(--color-warning-light)' : 'var(--color-primary-light)',
    color: revealed ? 'var(--color-warning-text)' : 'var(--color-primary)',
    padding: '0 10px', borderRadius: 8, cursor: 'pointer',
    fontSize: 11, fontWeight: 700,
    display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap',
  }),
  bottom: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '16px 24px', borderTop: '1px solid var(--color-hairline)',
    background: 'var(--color-surface-page)', flexShrink: 0,
  },
  cancelBtn: {
    padding: '10px 18px', background: 'var(--color-surface)', color: 'var(--color-ink-muted)',
    border: '1px solid var(--color-hairline)', borderRadius: 9, cursor: 'pointer',
    fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6,
  },
  saveBtn: (saving) => ({
    padding: '10px 22px', background: saving ? 'var(--color-ink-muted)' : 'var(--color-primary)',
    color: '#FFFFFF', border: 'none', borderRadius: 9,
    cursor: saving ? 'not-allowed' : 'pointer',
    fontSize: 13, fontWeight: 700,
    display: 'flex', alignItems: 'center', gap: 6,
  }),
};

// ── Accordion section atom ────────────────────────────────
const Accordion = ({ title, icon, accent, description, expanded, onToggle, children }) => (
  <div style={s.accordionBlock}>
    <div style={s.accordionHeader(expanded, accent)} onClick={onToggle}>
      <div style={s.accordionTitle}>
        <span className="material-icons" style={{ fontSize: 18, color: accent }}>{icon}</span>
        <span style={s.accordionLabel(accent)}>{title}</span>
        {description && <span style={s.accordionDescription}>· {description}</span>}
      </div>
      <span className="material-icons" style={{ fontSize: 20, color: 'var(--color-ink-muted)', transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>
        expand_more
      </span>
    </div>
    {expanded && <div style={s.accordionBody}>{children}</div>}
  </div>
);

// ── Field atoms ────────────────────────────────────────────
const TextField = ({ label, name, value, onChange, onBlur, placeholder, error, locked, type = 'text', hint, maxLength, min, max }) => (
  <div style={s.field}>
    <label style={s.label}>
      {label}
      {locked && <span style={s.lockBadge}>
        <span className="material-icons" style={{ fontSize: 10 }}>lock</span> LOCKED
      </span>}
    </label>
    <input
      type={type} name={name} value={value || ''} onChange={onChange}
      placeholder={placeholder} disabled={locked} maxLength={maxLength} min={min} max={max}
      style={s.input(locked, error)}
      onFocus={e => !locked && (e.target.style.borderColor = 'var(--color-primary)', e.target.style.boxShadow = '0 0 0 3px rgba(27,111,194,0.14)')}
      onBlur={e => {
        if (locked) return;
        e.target.style.borderColor = error ? 'var(--color-danger)' : 'var(--color-hairline)';
        e.target.style.boxShadow = 'none';
        if (onBlur) onBlur(e);
      }}
    />
    {error && <span style={s.error}>{error}</span>}
    {hint && !error && <span style={s.hint}>{hint}</span>}
  </div>
);

// A value already on the record stays visible even when the list no longer offers it.
const withStored = (options, value) => (value && !options.includes(value) ? [...options, value] : options);

const SelectField = ({ label, name, value, onChange, options, error, placeholder = 'Select...', locked, hint }) => (
  <div style={s.field}>
    <label style={s.label}>
      {label}
      {locked && <span style={s.lockBadge}>
        <span className="material-icons" style={{ fontSize: 10 }}>lock</span> LOCKED
      </span>}
    </label>
    <select name={name} value={value || ''} onChange={onChange} disabled={locked} style={s.select(error, locked)}
      onFocus={e => !locked && (e.target.style.borderColor = 'var(--color-primary)', e.target.style.boxShadow = '0 0 0 3px rgba(27,111,194,0.14)')}
      onBlur={e => !locked && (e.target.style.borderColor = error ? 'var(--color-danger)' : 'var(--color-hairline)', e.target.style.boxShadow = 'none')}>
      {placeholder !== null && <option value="">{placeholder}</option>}
      {options.map(o => typeof o === 'string'
        ? <option key={o} value={o}>{o}</option>
        : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
    {error && <span style={s.error}>{error}</span>}
    {hint && !error && <span style={s.hint}>{hint}</span>}
  </div>
);

const SensitiveField = ({ label, name, value, onChange, placeholder, revealed, onToggleReveal, hint, error, maxLength, inputMode, uppercase }) => (
  <div style={s.field}>
    <label style={s.label}>{label}</label>
    <div style={s.sensitiveWrapper}>
      <input
        type={revealed ? 'text' : 'password'}
        name={name} value={value || ''} onChange={onChange}
        placeholder={placeholder} maxLength={maxLength}
        inputMode={inputMode}
        style={{ ...s.input(false, error), flex: 1, textTransform: uppercase ? 'uppercase' : 'none' }}
        onFocus={e => (e.target.style.borderColor = 'var(--color-primary)', e.target.style.boxShadow = '0 0 0 3px rgba(27,111,194,0.14)')}
        onBlur={e => (e.target.style.borderColor = error ? 'var(--color-danger)' : 'var(--color-hairline)', e.target.style.boxShadow = 'none')}
      />
      <button type="button" onClick={onToggleReveal} style={s.revealBtn(revealed)}>
        <span className="material-icons" style={{ fontSize: 14 }}>{revealed ? 'visibility_off' : 'visibility'}</span>
        {revealed ? 'Hide' : 'Show'}
      </button>
    </div>
    {error && <span style={s.error}>{error}</span>}
    {hint && !error && <span style={s.hint}>{hint}</span>}
  </div>
);

// ── Main modal ────────────────────────────────────────────
const EditEmployeeModal = ({ isOpen, employee, onClose, onUpdate }) => {
  const { user } = useAuth();
  const isAdmin = (user?.role || '').toLowerCase() === 'admin';
  const [formData, setFormData] = useState({ ...employee });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const [expanded, setExpanded] = useState({
    identity: true, personal: false, employment: false,
    compensation: false, compliance: false, emergency: false,
  });
  const [reveal, setReveal] = useState({ aadhaar: false, pan: false, bank: false });
  // The probation of someone who is not an intern is a length from a list, counted from the join date. "custom" is a day that is not on the
  // list (one HR agreed): it is kept as it is until a length is chosen.
  const [probationLength, setProbationLength] = useState(() => probationLengthOf(employee?.joinDate, employee?.probationEndDate));

  useEffect(() => {
    if (employee) {
      setProbationLength(probationLengthOf(employee.joinDate, employee.probationEndDate));
      setFormData({
        ...employee,
        // a record from before first and last names has its whole name as the first name
        firstName: employee.firstName || employee.name || '',
        lastName: employee.lastName || '',
        reportingManager: employee.reportingManager || 'manager@oryfolks.com',
        panNumber: employee.panNumber ? sanitizePan(employee.panNumber) : '',
        bankAccountNumber: employee.bankAccountNumber ? sanitizeBankAccount(employee.bankAccountNumber) : '',
      });
      setErrors({});
    }
  }, [employee, isOpen]);

  // Whether pay already on record may still be typed over: the server knows about payslips, pay runs and raises.
  const [correctionRule, setCorrectionRule] = useState(null);
  useEffect(() => {
    if (!isOpen || !employee?.id) return undefined;
    if (!(Number(employee.salary) > 0 || Number(employee.annualCtc) > 0)) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const r = await api.get(`/employees/${employee.id}/pay-correction`);
        if (!cancelled) setCorrectionRule({ id: employee.id, ...r.data });
      } catch {
        if (!cancelled) setCorrectionRule(null);   // stays locked
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen, employee]);

  // Reporting Manager is chosen from this list; null until it has loaded.
  const [managers, setManagers] = useState(null);
  useEffect(() => {
    if (!isOpen) return;
    api.get('/employees/reporting-managers')
      .then(r => setManagers(Array.isArray(r.data) ? r.data : null))
      .catch(() => toast.error('Could not load the list of reporting managers.'));
  }, [isOpen]);

  const ownEmail = (employee?.email || '').toLowerCase();
  const managerChoices = (managers || []).filter(m => m.email.toLowerCase() !== ownEmail);
  // the stored value may be an e-mail in another case, a name or an employee ID
  const chosenManager = resolveManager(formData.reportingManager, managerChoices);
  const managerHint = managers && !chosenManager && formData.reportingManager
    ? (resolveManager(formData.reportingManager, managers)
      ? 'An employee cannot be their own reporting manager. Choose another.'
      : `Currently "${formData.reportingManager}", which is not a manager. Choose one.`)
    : undefined;

  const toggle =(key) => setExpanded(prev => ({ ...prev, [key]: !prev[key] }));

  // Fields with a strict character set are sanitized on every change — this also
  // covers paste, since a paste fires the same change event as typing, so there is
  // no separate path that bypasses the restriction. Mirrors AddEmployeeWizard's
  // FIELD_SANITIZERS (see employeeValidation.js — the shared source both draw from).
  const FIELD_SANITIZERS = {
    firstName: sanitizeName,
    lastName: sanitizeName,
    phone: sanitizePhone,
    designation: sanitizeDesignation,
    aadhaarNumber: sanitizeAadhaar,
    panNumber: sanitizePan,
    bankName: sanitizeBankName,
    bankAccountNumber: sanitizeBankAccount,
    ifscCode: sanitizeIfsc,
    uan: sanitizeUan,
    esiNumber: sanitizeEsi,
    pfNumber: sanitizePfNumber,
    emergencyContactName: sanitizeName,
    emergencyContactPhone: sanitizePhone,
    address: sanitizeAddress,
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const sanitizer = FIELD_SANITIZERS[name];
    setFormData(prev => ({ ...prev, [name]: sanitizer ? sanitizer(value) : value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
  };

  // The probation counts from the join date, so correcting the joining date moves its end and keeps the length chosen ("Not applicable"
  // stays none; a day agreed with HR that is not on the list is left alone). An intern has no probation, and someone who was made
  // Full-Time from an internship has the probation that move started, which does not follow the join date: neither is recalculated here.
  const internNow = isIntern(formData.employmentType, formData.designation || formData.role);
  // CTC = Monthly Gross × 12: typing either figure fills in the other
  const salaryPolicy = useSalaryPolicy();
  // Once pay is on record it moves only through an approved raise; a first entry can still be made here, and a wrongly typed figure
  // can be corrected while the server says nothing has been paid on it.
  const hasPay = Number(employee?.salary) > 0 || Number(employee?.annualCtc) > 0;
  const rule = correctionRule && correctionRule.id === employee?.id ? correctionRule : null;
  const correctable = hasPay && rule?.allowed === true;
  const payLocked = hasPay && !correctable;
  const payHint = payLocked
    ? rule?.reason || "Pay changes go through Compensation: a raise that HR approves."
    : correctable ? "No payslip yet: a wrongly typed figure can be corrected here." : undefined;
  const ctcOpts = ctcOptions(formData.employmentType, formData.designation || formData.role, salaryPolicy);
  // only a changed pay is checked against the rule, as on the server: someone whose figures predate it can still have their
  // address corrected
  const payChanged = String(formData.salary ?? '') !== String(employee?.salary ?? '')
    || String(formData.annualCtc ?? '') !== String(employee?.annualCtc ?? '');
  const formerIntern = !internNow && formData.internshipMonths != null;
  const handleJoinDateChange = (e) => {
    const joinDate = e.target.value;
    let probationEndDate = formData.probationEndDate;
    if (formerIntern) {
      probationEndDate = formData.probationEndDate || '';
    } else if (probationLength !== 'custom') {
      probationEndDate = Number(probationLength) > 0 ? endOfPeriod(joinDate, probationLength) : '';
    }
    setFormData(prev => ({ ...prev, joinDate, probationEndDate }));
    if (errors.joinDate) setErrors(prev => ({ ...prev, joinDate: '' }));
  };

  // Choosing a probation length sets the day it ends. "Not applicable" clears it, and nobody with no probation is on probation.
  const handleProbationChange = (e) => {
    const value = e.target.value;
    setProbationLength(value);
    if (value === 'custom') return;
    const months = Number(value);
    setFormData(prev => ({
      ...prev,
      probationMonths: months,
      probationEndDate: months > 0 ? endOfPeriod(prev.joinDate, months) : '',
      status: months === 0 && prev.status === 'Probation' ? 'Active' : prev.status,
    }));
  };

  // Collapse repeated spaces on blur, not per keystroke (see AddEmployeeWizard).
  const handleNameBlur = (field) => () => {
    setFormData(prev => ({ ...prev, [field]: collapseSpaces(prev[field] || '').trim() }));
  };

  const validate = () => {
    const newErr = {};

    // a last name is asked for once the record has one: people added before the field can still be edited
    const firstError = validateName(formData.firstName, { requiredMessage: 'First name is required' });
    if (firstError) newErr.firstName = firstError;
    const lastError = validateName(formData.lastName, { required: !!employee.lastName, requiredMessage: 'Last name is required' });
    if (lastError) newErr.lastName = lastError;
    else if (!firstError && fullNameOf(formData.firstName, formData.lastName).length > NAME_MAX) {
      newErr.lastName = `First and last name together: ${NAME_MAX} characters at most.`;
    }
    // what Add Employee requires cannot be emptied here; a record that never had it can still be saved
    [['nationality', 'Nationality'], ['address', 'Address'], ['workLocation', 'Work Location'], ['relationship', 'Relationship']]
      .forEach(([field, label]) => {
        if (String(employee[field] || '').trim() && !String(formData[field] || '').trim()) newErr[field] = `${label} is required`;
      });
    const phoneError = validatePhone(formData.phone, { required: false });
    if (phoneError) newErr.phone = phoneError;
    if (!formData.department) newErr.department = 'Department is required';
    const designationError = validateDesignation(formData.designation || formData.role);
    if (designationError) newErr.designation = designationError;
    if (!formData.workState) newErr.workState = 'Work State is required';
    if (!formData.taxRegime) newErr.taxRegime = 'Tax Regime is required';

    // Optional on edit (unlike Add, DOB/Join Date aren't force-required here — see
    // CLAUDE.md §11), but format IS checked whenever a value is present, including
    // the "not an absurd year" guard (a native date picker's year segment isn't
    // capped at 4 digits in every browser).
    const dobError = validateDateOfBirth(formData.dateOfBirth, { required: false });
    if (dobError) newErr.dateOfBirth = dobError;
    const joinDateError = validateJoinDate(formData.joinDate, formData.dateOfBirth, { required: false });
    if (joinDateError) newErr.joinDate = joinDateError;

    const panError = validatePan(formData.panNumber, { required: false });
    if (panError) newErr.panNumber = panError;
    const aadhaarError = validateAadhaar(formData.aadhaarNumber);
    if (aadhaarError) newErr.aadhaarNumber = aadhaarError;
    // only a changed bank or IFSC is checked against each other, so that an old record can still be edited
    const bankTouched = ['bankName', 'ifscCode'].some(
      (key) => String(formData[key] || '').trim().toUpperCase() !== String(employee[key] || '').trim().toUpperCase());
    const ifscError = validateIfsc(formData.ifscCode, { required: false, bankName: bankTouched ? formData.bankName : undefined });
    if (ifscError) newErr.ifscCode = ifscError;
    const bankAccountError = validateBankAccount(formData.bankAccountNumber, { required: false });
    if (bankAccountError) newErr.bankAccountNumber = bankAccountError;
    const bankNameError = validateBankName(formData.bankName, { required: false });
    if (bankNameError) newErr.bankName = bankNameError;
    const uanError = validateUan(formData.uan);
    if (uanError) newErr.uan = uanError;
    const esiError = validateEsi(formData.esiNumber);
    if (esiError) newErr.esiNumber = esiError;
    const pfError = validatePfNumber(formData.pfNumber);
    if (pfError) newErr.pfNumber = pfError;
    const emergencyNameError = validateEmergencyContactName(formData.emergencyContactName, { required: false });
    if (emergencyNameError) newErr.emergencyContactName = emergencyNameError;
    const emergencyPhoneError = validateEmergencyContactPhone(formData.emergencyContactPhone, { required: false });
    if (emergencyPhoneError) newErr.emergencyContactPhone = emergencyPhoneError;
    const addressError = validateAddress(formData.address);
    if (addressError) newErr.address = addressError;
    // Mandatory, from the list. If the list could not be loaded the stored value is kept rather than blocking every edit.
    const reportingManagerError = managers?.length && !chosenManager
      ? 'Reporting Manager is required'
      : validateNotOwnReportingManager(chosenManager || formData.reportingManager, formData.email, formData.employeeId);
    if (reportingManagerError) newErr.reportingManager = reportingManagerError;

    // Compensation fields were never validated on edit (unlike Add Employee, which at
    // least blocks <= 0) — a negative, zero or absurd CTC could be typed and saved.
    const MAX_ANNUAL_CTC = 100000000; // ₹10,00,00,000 — realistic ceiling for this SME payroll
    if (formData.salary !== undefined && formData.salary !== '') {
      const salary = Number(formData.salary);
      if (!Number.isFinite(salary) || salary <= 0) newErr.salary = 'Monthly gross must be greater than 0';
      else if (salary > MAX_ANNUAL_CTC) newErr.salary = 'Monthly gross is unrealistically large';
    }
    if (formData.annualCtc !== undefined && formData.annualCtc !== '') {
      const ctc = Number(formData.annualCtc);
      if (!Number.isFinite(ctc) || ctc <= 0) newErr.annualCtc = 'Annual CTC must be greater than 0';
      else if (ctc > MAX_ANNUAL_CTC) newErr.annualCtc = 'Annual CTC is unrealistically large';
      else {
        const ctcVsGrossError = payChanged ? validateCtcAgainstGross(ctc, formData.salary, ctcOpts) : '';
        if (ctcVsGrossError) newErr.annualCtc = ctcVsGrossError;
      }
    }
    if (formData.variablePayPct !== undefined && formData.variablePayPct !== '') {
      const pct = Number(formData.variablePayPct);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100)
        newErr.variablePayPct = 'Variable Pay % must be between 0 and 100';
    }

    if (correctable && payChanged && !String(formData.salaryChangeReason || '').trim()) {
      newErr.salaryChangeReason = 'Say why the pay is being corrected';
    }

    // Moving to Notice Period or off the books needs the day pay stops. A new termination asks for it in the e-mail pop-up.
    const needsDay = formData.status !== employee.status && (formData.status === 'Notice Period'
      || (['Absconded', 'Deceased'].includes(formData.status) && !hasLeft(employee.status)));
    if (needsDay && !formData.lastWorkingDay) newErr.lastWorkingDay = 'Last working day is required';

    setErrors(newErr);

    if (Object.keys(newErr).length > 0) {
      const firstField = Object.keys(newErr)[0];
      const firstMessage = newErr[firstField];
      toast.error(`${firstField}: ${firstMessage}`);

      const sectionMap = {
        salary: 'compensation', annualCtc: 'compensation', salaryChangeReason: 'compensation',
        firstName: 'identity', lastName: 'identity', phone: 'identity',
        dateOfBirth: 'personal', nationality: 'personal', workLocation: 'employment', relationship: 'emergency',
        department: 'employment', designation: 'employment', workState: 'employment',
        reportingManager: 'employment', joinDate: 'employment', lastWorkingDay: 'employment',
        taxRegime: 'compensation',
        panNumber: 'compliance', aadhaarNumber: 'compliance', ifscCode: 'compliance',
        uan: 'compliance', pfNumber: 'compliance', esiNumber: 'compliance',
        bankName: 'compliance', bankAccountNumber: 'compliance',
        emergencyContactName: 'emergency', emergencyContactPhone: 'emergency', address: 'emergency',
      };
      const section = sectionMap[firstField];
      if (section) setExpanded(prev => ({ ...prev, [section]: true }));
      return false;
    }
    return true;
  };

  const save = async (extra = {}) => {
    setSaving(true);
    try {
      await onUpdate({ ...formData, name: fullNameOf(formData.firstName, formData.lastName), reportingManager: chosenManager || formData.reportingManager, ...extra });
      toast.success('Employee updated');
    } catch (e) {
      console.error('Update error:', e);
      toast.error(e?.response?.data?.message || 'Failed to update employee');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    // Letting someone go: the e-mail they will get is checked first. Someone who has already left is not e-mailed again.
    if (formData.status === 'Terminated' && !hasLeft(employee.status)) {
      setConfirmingEnd(true);
      return;
    }
    await save();
  };

  const confirmEnd = async (answer) => {
    await save(terminationChanges(answer));
    setConfirmingEnd(false);
  };

  if (!isOpen) return null;

  const fieldsFilled = (fields) => fields.filter(f => formData[f] && String(formData[f]).trim() !== '').length;

  return (
    <div style={s.overlay}>
      <div style={s.box}>
        {/* Header */}
        <div style={s.topBar}>
          <div style={s.title}>Edit Employee — {employee.name}</div>
          <button style={s.closeBtn} onClick={onClose}>
            <span className="material-icons" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>
        <div style={s.gradientLine} />

        {/* Body */}
        <div style={s.body}>

          {/* ── 1. IDENTITY ── */}
          <Accordion
            title="Identity"
            icon="badge"
            accent="var(--color-primary)"
            description={`${fieldsFilled(['firstName','lastName','email','phone','employeeId'])}/5 fields`}
            expanded={expanded.identity}
            onToggle={() => toggle('identity')}
          >
            <TextField label="Employee ID" name="employeeId" value={formData.employeeId} locked hint="System identifier — cannot be changed" />
            <TextField label="Email" name="email" value={formData.email} locked hint="Login credential — cannot be changed" />
            <TextField label="First Name *" name="firstName" value={formData.firstName || ''} onChange={handleChange} onBlur={handleNameBlur('firstName')} error={errors.firstName} maxLength={35}
              hint="Letters, spaces, hyphens and apostrophes only." placeholder="e.g. Rahul" />
            <TextField label={employee.lastName ? 'Last Name *' : 'Last Name'} name="lastName" value={formData.lastName || ''} onChange={handleChange} onBlur={handleNameBlur('lastName')} error={errors.lastName} maxLength={35}
              hint={employee.lastName ? 'Surname.' : 'Surname. Not filled in for this person yet.'} placeholder="e.g. Sharma" />
            <TextField label="Personal Email" name="personalEmail" type="email" value={formData.personalEmail || ''} onChange={handleChange} maxLength={255}
              hint="Their own address. After they leave, password reset codes go here." placeholder="name@example.com" />
            <TextField label="Phone Number" name="phone" value={formData.phone} onChange={handleChange} error={errors.phone} maxLength={10}
              hint="10 digits starting with 6–9." placeholder="9876543210" />
          </Accordion>

          {/* ── 2. PERSONAL ── */}
          <Accordion
            title="Personal Details"
            icon="person"
            accent="var(--color-primary-hover)"
            description={`${fieldsFilled(['dateOfBirth','gender','maritalStatus','nationality','bloodGroup'])}/5 fields`}
            expanded={expanded.personal}
            onToggle={() => toggle('personal')}
          >
            <TextField label="Date of Birth" name="dateOfBirth" type="date" value={formData.dateOfBirth} onChange={handleChange} error={errors.dateOfBirth} min={dateMinISO()} max={dobMaxISO()} hint="Must be at least 18 years old." />
            <SelectField label="Gender" name="gender" value={formData.gender} onChange={handleChange} options={['Male','Female','Other']} />
            <SelectField label="Marital Status" name="maritalStatus" value={formData.maritalStatus} onChange={handleChange} options={['Single','Married','Divorced','Widowed']} />
            <SelectField label="Nationality *" name="nationality" value={formData.nationality || 'Indian'} onChange={handleChange} options={['Indian','NRI','Foreign National']} error={errors.nationality} />
            <SelectField label="Blood Group" name="bloodGroup" value={formData.bloodGroup} onChange={handleChange} options={BLOOD_GROUPS} />
          </Accordion>

          {/* ── 3. EMPLOYMENT ── */}
          <Accordion
            title="Employment Details"
            icon="work"
            accent="var(--color-primary)"
            description={`${fieldsFilled(['department','designation','employmentType','joinDate','status','reportingManager','workState','workLocation'])}/8 fields`}
            expanded={expanded.employment}
            onToggle={() => toggle('employment')}
          >
            <SelectField label="Department *" name="department" value={formData.department} onChange={handleChange} options={DEPARTMENTS} error={errors.department} />
            <TextField label="Designation *" name="designation" value={formData.designation || formData.role} onChange={handleChange} error={errors.designation} maxLength={100} placeholder="e.g. Software Engineer" />
            <SelectField label="Employment Type" name="employmentType" value={formData.employmentType || 'Full-Time'} onChange={handleChange} options={['Full-Time','Part-Time','Contract','Intern','Consultant']} />
            <TextField label="Date of Joining" name="joinDate" type="date" value={formData.joinDate} onChange={handleJoinDateChange} error={errors.joinDate} min={dateMinISO()} max={joinDateMaxISO()} />
            {internNow && (
              <SelectField label="Internship Duration" name="internshipMonths" value={formData.internshipMonths != null ? String(formData.internshipMonths) : ''}
                onChange={handleChange} placeholder="Not recorded"
                options={INTERNSHIP_MONTHS.map(n => ({ value: String(n), label: monthsLabel(n) }))}
                hint={formData.internshipMonths != null && formData.joinDate
                  ? `Ends on ${dayText(endOfPeriod(formData.joinDate, formData.internshipMonths))}.`
                  : 'Not recorded: choose a length to set the day the internship ends.'} />
            )}
            {internNow && (
              <>
                <TextField label="Role after internship" name="fullTimeDesignation" value={formData.fullTimeDesignation || ''} onChange={handleChange} maxLength={150}
                  hint="They move to this role by themselves when the internship ends." />
                <TextField label="Monthly Gross after internship" name="fullTimeMonthlyGross" value={formData.fullTimeMonthlyGross ?? ''} onChange={handleChange} maxLength={8}
                  hint="Whole rupees." />
              </>
            )}
            {(
              <>
                {formerIntern && formData.probationMonths != null && (
                  <TextField label="Probation Period" name="probationMonths" value={probationLabel(formData.probationMonths)} locked
                    hint="Counted from the date of joining." />
                )}
                {formerIntern ? (
                  <TextField label="Probation End Date" name="probationEndDate" type="date" value={formData.probationEndDate} onChange={handleChange} min={dateMinISO()}
                    hint="Counted from the date of joining — edit if HR has agreed a different period." />
                ) : (
                  <SelectField label="Probation Period" name="probationLength" value={probationLength} onChange={handleProbationChange} placeholder={null}
                    options={[
                      ...(probationLength === 'custom' ? [{ value: 'custom', label: `Custom: ends ${dayText(formData.probationEndDate)}` }] : []),
                      ...PROBATION_MONTHS.map(n => ({ value: String(n), label: probationLabel(n) })),
                    ]}
                    hint={probationLength === 'custom' ? 'A day agreed with HR. Choose a length to replace it.'
                      : Number(probationLength) === 0 ? 'No probation.'
                      : (formData.probationEndDate ? `Ends on ${dayText(formData.probationEndDate)}.` : 'Counted from the date of joining.')} />
                )}
              </>
            )}
            <SelectField label="Status" name="status" value={formData.status || 'Active'} onChange={handleChange} options={EMPLOYEE_STATUSES} />
            {carriesLastWorkingDay(formData.status) && (
              <TextField label="Last Working Day" name="lastWorkingDay" type="date" value={formData.lastWorkingDay} onChange={handleChange} error={errors.lastWorkingDay} />
            )}
            <SelectField label="Reporting Manager *" name="reportingManager" value={chosenManager} onChange={handleChange} error={errors.reportingManager} hint={managerHint} placeholder="Select reporting manager"
              options={managerChoices.map(m => ({ value: m.email, label: managerLabel(m) }))} />
            <SelectField label="Work State *" name="workState" value={formData.workState} onChange={handleChange} options={INDIAN_STATES} error={errors.workState} />
            <TextField label="Work Location *" name="workLocation" value={formData.workLocation || ''} onChange={handleChange} error={errors.workLocation} maxLength={100} placeholder="e.g. Nellore" />
          </Accordion>

          {/* ── 4. COMPENSATION ── */}
          <Accordion
            title="Compensation"
            icon="payments"
            accent="var(--color-success)"
            description={`${fieldsFilled(['salary','annualCtc','taxRegime','variablePayPct'])}/4 fields`}
            expanded={expanded.compensation}
            onToggle={() => toggle('compensation')}
          >
            <TextField
              label="Monthly Gross (₹)" name="salary" type="number" value={formData.salary}
              onChange={(e) => {
                const raw = e.target.value;
                const gross = parseFloat(raw);
                // Payroll computation reads annualCtc first, falling back to salary only when
                // annualCtc is unset — editing gross alone left annualCtc stale and payslips
                // kept paying the old amount even though the employee list showed the new gross.
                // the CTC this gross gives: gross × 12, as the Salary Structure table shows
                setFormData(prev => ({
                  ...prev,
                  salary: raw,
                  annualCtc: raw === '' || isNaN(gross) ? '' : annualCtcFor(gross, ctcOpts),
                }));
                if (errors.salary) setErrors(prev => ({ ...prev, salary: '' }));
              }}
              placeholder="e.g. 35000" error={errors.salary}
              locked={payLocked}
              hint={payHint}
            />
            <TextField label="Annual CTC (₹)" name="annualCtc" type="number" value={formData.annualCtc} locked={payLocked} onChange={(e) => {
              // the gross this CTC gives: CTC / 12
              const raw = e.target.value;
              const ctc = parseFloat(raw);
              setFormData(prev => ({
                ...prev,
                annualCtc: raw,
                salary: raw === '' || isNaN(ctc) || ctc <= 0 ? prev.salary : String(monthlyGrossForCtc(ctc, ctcOpts)),
              }));
              if (errors.annualCtc) setErrors(prev => ({ ...prev, annualCtc: '' }));
            }} placeholder="e.g. 420000" error={errors.annualCtc} />
            {correctable && payChanged && (
              <TextField label="Why is the pay being corrected? *" name="salaryChangeReason" value={formData.salaryChangeReason || ''}
                onChange={handleChange} error={errors.salaryChangeReason} maxLength={500} placeholder="e.g. typed wrong when added" />
            )}
            <SelectField label="Tax Regime *" name="taxRegime" value={formData.taxRegime || 'New'} onChange={handleChange} options={['New','Old']} error={errors.taxRegime}
              locked={!isAdmin} hint={!isAdmin ? 'Regime changes are Admin-only.' : undefined} />
            <TextField label="Variable Pay %" name="variablePayPct" type="number" value={formData.variablePayPct} onChange={handleChange} placeholder="e.g. 15" error={errors.variablePayPct} />
            {formData.salary > 0 && (
              <div style={{ gridColumn: '1 / -1' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 8 }}>Salary Structure &amp; Gross CTC</div>
                <SalaryStructureTable monthlyGross={formData.salary} employmentType={formData.employmentType} designation={formData.designation || formData.role} />
              </div>
            )}
          </Accordion>

          {/* ── 5. COMPLIANCE & BANKING ── */}
          <Accordion
            title="Statutory IDs & Banking"
            icon="verified_user"
            accent="var(--color-warning-text)"
            description={`${fieldsFilled(['aadhaarNumber','panNumber','uan','pfNumber','esiNumber','bankName','bankAccountNumber','ifscCode'])}/8 fields`}
            expanded={expanded.compliance}
            onToggle={() => toggle('compliance')}
          >
            <SensitiveField label="Aadhaar Number" name="aadhaarNumber" value={formData.aadhaarNumber} onChange={handleChange} maxLength={12} revealed={reveal.aadhaar} onToggleReveal={() => setReveal(r => ({...r, aadhaar: !r.aadhaar}))} placeholder="12 digits, no spaces" error={errors.aadhaarNumber} hint="Exactly 12 digits, no spaces." />
            <SensitiveField label="PAN Number" name="panNumber" value={formData.panNumber} onChange={handleChange} maxLength={10} uppercase revealed={reveal.pan} onToggleReveal={() => setReveal(r => ({...r, pan: !r.pan}))} placeholder="ABCDE1234F" error={errors.panNumber} hint="10 characters (format: ABCDE1234F)." />
            <TextField label="UAN" name="uan" value={formData.uan} onChange={handleChange} error={errors.uan} maxLength={12} placeholder="12-digit UAN" hint="Exactly 12 digits." />
            <TextField label="PF Account Number" name="pfNumber" value={formData.pfNumber} onChange={handleChange} error={errors.pfNumber} maxLength={30} placeholder="e.g. APNLR/12345/001/000001" />
            <TextField label="ESI Number" name="esiNumber" value={formData.esiNumber} onChange={handleChange} error={errors.esiNumber} maxLength={10} placeholder="Required if gross ≤ ₹21,000" hint={formData.salary && Number(formData.salary) <= 21000 && !formData.esiNumber ? 'Mandatory — gross ≤ ₹21,000' : ''} />
            <TextField label="Bank Name" name="bankName" value={formData.bankName} onChange={handleChange} error={errors.bankName} maxLength={100} placeholder="e.g. HDFC Bank" />
            <SensitiveField label="Account Number" name="bankAccountNumber" value={formData.bankAccountNumber} onChange={handleChange} maxLength={18} inputMode="numeric" revealed={reveal.bank} onToggleReveal={() => setReveal(r => ({...r, bank: !r.bank}))} placeholder="9 to 18 digits (numbers only)" error={errors.bankAccountNumber} hint="9 to 18 digits (numbers only, no spaces)." />
            <TextField label="IFSC Code" name="ifscCode" value={formData.ifscCode} onChange={handleChange} maxLength={11} placeholder={ifscExample(formData.bankName)} error={errors.ifscCode} hint={`11-character IFSC code. Example: ${ifscExample(formData.bankName)}`} />
            <SelectField label="Account Type" name="accountType" value={formData.accountType || 'Savings'} onChange={handleChange} options={['Savings','Current','Salary']} />
          </Accordion>

          {/* ── 6. EMERGENCY & ADDRESS ── */}
          <Accordion
            title="Emergency Contact & Address"
            icon="emergency"
            accent="var(--color-danger)"
            description={`${fieldsFilled(['emergencyContactName','emergencyContactPhone','relationship','address'])}/4 fields`}
            expanded={expanded.emergency}
            onToggle={() => toggle('emergency')}
          >
            <TextField label="Emergency Contact Name" name="emergencyContactName" value={formData.emergencyContactName} onChange={handleChange} onBlur={handleNameBlur('emergencyContactName')} error={errors.emergencyContactName} maxLength={35} placeholder="Full name" />
            <TextField label="Emergency Contact Phone" name="emergencyContactPhone" value={formData.emergencyContactPhone} onChange={handleChange} error={errors.emergencyContactPhone} maxLength={10} placeholder="10-digit mobile (numbers only)" hint="10 digits starting with 6–9 (numbers only, no alphabets/spaces)." />
            <SelectField label="Relationship *" name="relationship" value={formData.relationship} onChange={handleChange} options={withStored(['Spouse','Father','Mother','Parent','Sibling','Child','Friend','Other'], formData.relationship)} error={errors.relationship} />
            <div style={{ ...s.field, gridColumn: '1 / -1' }}>
              <label style={s.label}>Full Address *</label>
              <textarea name="address" value={formData.address || ''} onChange={handleChange} rows="2" maxLength={250} placeholder="Complete address with pincode" style={{ ...s.textarea, borderColor: errors.address ? 'var(--color-danger)' : 'var(--color-hairline)' }}
                onFocus={e => (e.target.style.borderColor = 'var(--color-primary)', e.target.style.boxShadow = '0 0 0 3px rgba(27,111,194,0.14)')}
                onBlur={e => (e.target.style.borderColor = errors.address ? 'var(--color-danger)' : 'var(--color-hairline)', e.target.style.boxShadow = 'none')} />
              {errors.address && <span style={s.error}>{errors.address}</span>}
            </div>
          </Accordion>

        </div>

        {/* Footer */}
        <div style={s.bottom}>
          <div style={{ fontSize: 11, color: 'var(--color-ink-muted)' }}>
            <span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom' }}>info</span>
            &nbsp;Click any section to expand. Locked fields cannot be changed here.
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button style={s.cancelBtn} onClick={onClose}>
              <span className="material-icons" style={{ fontSize: 15 }}>close</span> Cancel
            </button>
            <button style={s.saveBtn(saving)} onClick={handleSubmit} disabled={saving}>
              <span className="material-icons" style={{ fontSize: 15 }}>{saving ? 'hourglass_empty' : 'save'}</span>
              {saving ? 'Saving…' : 'Update Employee'}
            </button>
          </div>
        </div>
      </div>
      {confirmingEnd && (
        <TerminationPreviewModal employeeId={employee.employeeId} name={employee.name} lastWorkingDay={formData.lastWorkingDay || ''}
          onConfirm={confirmEnd} onCancel={() => setConfirmingEnd(false)} />
      )}
    </div>
  );
};

export default EditEmployeeModal;
