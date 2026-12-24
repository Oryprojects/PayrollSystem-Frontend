import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { toast } from 'sonner';
import { C, GRADIENT, fonts, Button } from '../ui-kit';
import SalaryStructureTable from './SalaryStructureTable';
import { managerLabel } from '../../utils/reportingManagers';
import { annualCtcFor, ctcOptions, monthlyGrossForCtc } from '../../utils/salaryStructure';
import { useSalaryPolicy } from '../../utils/salaryPolicy';
import { DEFAULT_INTERNSHIP_MONTHS, DEFAULT_PROBATION_MONTHS, INTERNSHIP_MONTHS, PROBATION_MONTHS, dayText, endOfPeriod, isIntern, monthsLabel, probationLabel } from '../../utils/employmentPeriods';
import { ifscExample } from '../../utils/bankIfsc';
import {
    validateName, validateEmail, validatePhone, validateDateOfBirth, validateJoinDate,
    validateDesignation, validatePan, validateAadhaar, validateBankName, validateBankAccount,
    validateIfsc, validateUan, validateEsi, validatePfNumber, validateEmergencyContactName,
    validateEmergencyContactPhone, validatePincode, validateMonthlyGross, validateCtcAgainstGross,
    validateNotOwnReportingManager,
    sanitizeName, sanitizePhone, sanitizeCity, sanitizePincode, sanitizeAddress, sanitizeDesignation,
    sanitizePan, sanitizeAadhaar, sanitizeBankAccount, sanitizeIfsc, sanitizeUan, sanitizeEsi,
    sanitizePfNumber, sanitizeBankName, collapseSpaces, fullNameOf, validateNameParts, dateMinISO, joinDateMaxISO, dobMaxISO,
    BLOOD_GROUPS,
} from '../../utils/employeeValidation';

const INDIAN_STATES = [
    'Andhra Pradesh', 'Karnataka', 'Tamil Nadu', 'Telangana', 'Maharashtra',
    'Kerala', 'West Bengal', 'Gujarat', 'Delhi', 'Haryana', 'Punjab',
    'Rajasthan', 'Uttar Pradesh', 'Madhya Pradesh', 'Odisha', 'Other',
];

/* ── Aspiring Intelligence wizard styling (visual layer only) ─────────────── */
const w = {
    overlay: {
        position: 'fixed', inset: 0, background: 'rgba(12,28,54,0.55)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 9999, padding: '1.5rem', backdropFilter: 'blur(2px)',
    },
    modal: {
        background: C.white, borderRadius: 16, width: '100%', maxWidth: 860,
        maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 30px 70px rgba(12,28,54,0.3)',
    },
    header: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '18px 28px', background: C.navy, flexShrink: 0,
    },
    title: {
        fontFamily: fonts.display, fontSize: '1.1rem', fontWeight: 700,
        color: '#fff', letterSpacing: '-0.01em', margin: 0,
    },
    closeBtn: {
        background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
        color: 'rgba(255,255,255,0.8)', cursor: 'pointer', padding: 7, borderRadius: 10,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
    },
    hairline: { height: 3, background: GRADIENT, flexShrink: 0 },
    steps: {
        display: 'flex', justifyContent: 'space-between', gap: 8, padding: '16px 28px',
        background: C.bg, borderBottom: `1px solid ${C.border}`, flexShrink: 0,
        overflowX: 'auto',
    },
    step: (state) => ({ // state: 'done' | 'active' | 'todo'
        display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 0', minWidth: 0,
        opacity: state === 'todo' ? 0.55 : 1,
    }),
    stepIcon: (state) => ({
        width: 32, height: 32, borderRadius: 10, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: state === 'active' ? C.blue : state === 'done' ? C.greenL : C.sunken,
        color: state === 'active' ? '#fff' : state === 'done' ? C.green : C.muted,
        boxShadow: state === 'active' ? '0 4px 12px rgba(27,111,194,0.3)' : 'none',
        transition: 'all .2s ease',
    }),
    stepTitle: (state) => ({
        fontSize: '0.76rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        color: state === 'active' ? C.blue : state === 'done' ? C.green : C.muted,
    }),
    content: { flex: 1, overflowY: 'auto', padding: '22px 28px', background: C.bg },
    sectionH3: {
        fontFamily: fonts.display, fontSize: '1rem', fontWeight: 700, color: C.text,
        letterSpacing: '-0.01em', margin: '0 0 16px',
    },
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '14px 18px' },
    group: { display: 'flex', flexDirection: 'column', gap: 5 },
    label: { fontSize: '0.72rem', fontWeight: 700, color: C.textMid, textTransform: 'uppercase', letterSpacing: '0.06em' },
    input: {
        padding: '10px 12px', background: C.white, border: `1.5px solid ${C.border}`,
        borderRadius: 10, color: C.text, fontSize: '0.86rem', fontWeight: 500,
        fontFamily: 'inherit', outline: 'none', transition: 'border-color 0.15s, box-shadow 0.15s',
    },
    error: { fontSize: '0.72rem', color: C.red, fontWeight: 600 },
    hint: { color: C.muted, fontSize: 11 },
    footer: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
        padding: '14px 28px', borderTop: `1px solid ${C.border}`, background: C.white, flexShrink: 0,
    },
};

const focusOn = (e) => { e.target.style.borderColor = C.blue; e.target.style.boxShadow = '0 0 0 3px rgba(27,111,194,0.14)'; };

const AddEmployeeWizard = ({ isOpen, onClose, onAdd }) => {
    const [currentStep, setCurrentStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        // Step 1: Personal
        firstName: '', lastName: '', email: '', phone: '', dateOfBirth: '', gender: '',
        maritalStatus: '', nationality: 'Indian',
        bloodGroup: '', address: '', city: '', state: '', pincode: '',

        // Step 2: Professional — no separate "role": it duplicated designation and
        // silently drove the login role heuristic. The server derives it now.
        department: '', designation: '', joinDate: '',
        employmentType: 'Full-Time', workLocation: '', workState: '',
        reportingManager: '',                         // mandatory: chosen, never filled in for them
        probationMonths: DEFAULT_PROBATION_MONTHS,    // counted from the date of joining (0 = not applicable); an intern's runs alongside the internship
        fullTimeDesignation: '', fullTimeMonthlyGross: '', // interns only: what they move to by themselves when the internship ends
        internshipMonths: DEFAULT_INTERNSHIP_MONTHS,  // used only when the person is an intern
        pfNumber: '', uan: '',

        // Step 3: Salary
        salary: '', annualCtc: '', taxRegime: 'New', variablePayPct: '',

        // Step 4: Bank & Docs
        aadhaarNumber: '', panNumber: '', bankName: '',
        bankAccountNumber: '', ifscCode: '', accountType: 'Savings', esiNumber: '',

        // Step 5: Emergency
        emergencyContactName: '', emergencyContactPhone: '', relationship: '',
    });

    const [errors, setErrors] = useState({});
    // The ID the server would give this name now. Only shown: the one stored is fixed when the employee is saved.
    const [nextId, setNextId] = useState('');
    const fullName = fullNameOf(formData.firstName, formData.lastName);
    useEffect(() => {
        const first = (formData.firstName || '').trim();
        const last = (formData.lastName || '').trim();
        if (!isOpen || !first || !last) { setNextId(''); return undefined; }
        let current = true;
        const timer = setTimeout(() => {
            api.get('/employees/next-id', { params: { firstName: first, lastName: last } })
                .then((r) => { if (current) setNextId(r.data?.employeeId || ''); })
                .catch(() => { if (current) setNextId(''); });
        }, 300);
        return () => { current = false; clearTimeout(timer); };
    }, [isOpen, formData.firstName, formData.lastName]);
    // An intern (by employment type, or by a designation that names one) has an internship length and no probation yet
    const internForm = isIntern(formData.employmentType, formData.designation);
    // CTC = Monthly Gross × 12: typing either figure fills in the other, and a change of type or designation works the other
    // one out again from whichever was typed last
    const salaryPolicy = useSalaryPolicy();
    const ctcOpts = ctcOptions(formData.employmentType, formData.designation, salaryPolicy);
    const [payTypedLast, setPayTypedLast] = useState('gross');
    useEffect(() => {
        setFormData(prev => {
            if (payTypedLast === 'ctc') {
                const ctc = parseFloat(prev.annualCtc);
                const salary = isNaN(ctc) || ctc <= 0 ? prev.salary : String(monthlyGrossForCtc(ctc, ctcOpts));
                return salary === prev.salary ? prev : { ...prev, salary };
            }
            const gross = parseFloat(prev.salary);
            const annualCtc = isNaN(gross) || gross <= 0 ? prev.annualCtc : annualCtcFor(gross, ctcOpts);
            return annualCtc === prev.annualCtc ? prev : { ...prev, annualCtc };
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctcOpts.pfApplies, ctcOpts.pfCeiling]);
    // The probation is a length chosen from a list; the day it ends follows the join date (nothing for an intern or "Not applicable").
    const probationEnd = Number(formData.probationMonths) > 0 ? endOfPeriod(formData.joinDate, formData.probationMonths) : '';

    const steps = [
        { number: 1, title: 'Personal Info', icon: 'person' },
        { number: 2, title: 'Professional', icon: 'work' },
        { number: 3, title: 'Salary', icon: 'payments' },
        { number: 4, title: 'Bank & ID', icon: 'account_balance' },
        { number: 5, title: 'Emergency', icon: 'emergency' },
        { number: 6, title: 'Review & Submit', icon: 'fact_check' },
    ];

    // Name/email are validated live, on every keystroke, rather than only at
    // "Next" — the wizard should reject bad input as it's typed, not after
    // the fact. Delegates to the centralized employeeValidation module (shared
    // with EditEmployeeModal and mirrored server-side in EmployeeService.java).
    const validateField = (field, value) => {
        if (field === 'firstName') return validateName(value, { requiredMessage: 'First name is required' });
        if (field === 'lastName') return validateName(value, { requiredMessage: 'Last name is required' });
        if (field === 'email') return validateEmail(value);
        // Live, not just on "Next" — a native date picker's year segment isn't
        // always capped at 4 digits, so an absurd value (e.g. year 275760) should
        // show an error the moment it lands, not after advancing the step.
        if (field === 'dateOfBirth') return validateDateOfBirth(value);
        return '';
    };

    // Fields with a strict character set are sanitized on every change — this also
    // covers paste, since a paste fires the same change event as typing, so there is
    // no separate path that bypasses the restriction.
    const FIELD_SANITIZERS = {
        firstName: sanitizeName,
        lastName: sanitizeName,
        phone: sanitizePhone,
        city: sanitizeCity,
        pincode: sanitizePincode,
        address: sanitizeAddress,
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
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        const sanitizer = FIELD_SANITIZERS[name];
        const nextValue = sanitizer ? sanitizer(value) : value;
        setFormData(prev => ({ ...prev, [name]: nextValue }));
        if (name === 'firstName' || name === 'lastName' || name === 'email' || name === 'dateOfBirth') {
            setErrors(prev => ({ ...prev, [name]: validateField(name, nextValue) }));
        } else if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: '' }));
        }
    };

    // Collapse repeated spaces on blur (not per keystroke — collapsing while someone
    // is mid-typing "John  Doe" would fight the cursor). Only relevant to the
    // letters-and-spaces fields.
    const handleNameBlur = (field) => (e) => {
        setFormData(prev => ({ ...prev, [field]: collapseSpaces(prev[field]).trim() }));
        focusOff(field)(e);
    };

    // Reset state every time the wizard opens so stale errors never show on fresh open
    useEffect(() => {
        if (isOpen) {
            setCurrentStep(1);
            setErrors({});
        }
    }, [isOpen]);

    // Who may be chosen as Reporting Manager: the sign-ins that can do a manager's work (the server checks the same list).
    const [managers, setManagers] = useState([]);
    useEffect(() => {
        if (!isOpen) return;
        api.get('/employees/reporting-managers')
            .then((r) => setManagers(Array.isArray(r.data) ? r.data : []))
            .catch(() => toast.error('Could not load the list of reporting managers.'));
    }, [isOpen]);


    const validateStep = (step) => {
        const newErrors = {};
        if (step === 1) {
            Object.assign(newErrors, validateNameParts(formData.firstName, formData.lastName));
            const emailError = validateField('email', formData.email);
            if (emailError) newErrors.email = emailError;
            const phoneError = validatePhone(formData.phone);
            if (phoneError) newErrors.phone = phoneError;
            const dobError = validateDateOfBirth(formData.dateOfBirth);
            if (dobError) newErrors.dateOfBirth = dobError;
            if (!formData.gender) newErrors.gender = 'Gender is required';
            if (!formData.nationality) newErrors.nationality = 'Nationality is required';
            if (!formData.address.trim()) newErrors.address = 'Street address is required';
            if (!formData.city.trim()) newErrors.city = 'City is required';
            if (!formData.state) newErrors.state = 'State is required';
            const pincodeError = validatePincode(formData.pincode);
            if (pincodeError) newErrors.pincode = pincodeError;
        }
        if (step === 2) {
            if (!formData.department) newErrors.department = 'Department is required';
            const designationError = validateDesignation(formData.designation);
            if (designationError) newErrors.designation = designationError;
            if (!formData.workState) newErrors.workState = 'Work state required (drives PT calc)';
            if (!formData.workLocation.trim()) newErrors.workLocation = 'Work location is required';
            // Future joins are legitimate (pre-onboarding), but an UNBOUNDED date is how
            // EMP012 was created joining 11 Nov 2026 and rendering "-1y -4m" tenure.
            const joinDateError = validateJoinDate(formData.joinDate, formData.dateOfBirth);
            if (joinDateError) newErrors.joinDate = joinDateError;
            const uanError = validateUan(formData.uan);
            if (uanError) newErrors.uan = uanError;
            const pfError = validatePfNumber(formData.pfNumber);
            if (pfError) newErrors.pfNumber = pfError;
            const reportingManagerError = !formData.reportingManager
                ? 'Reporting Manager is required'
                : validateNotOwnReportingManager(formData.reportingManager, formData.email, null);
            if (reportingManagerError) newErrors.reportingManager = reportingManagerError;
            if (internForm) {
                const role = formData.fullTimeDesignation.trim();
                if (!role) newErrors.fullTimeDesignation = 'Enter the role they move to after the internship';
                else if (isIntern(null, role)) newErrors.fullTimeDesignation = 'Enter a role that is not an intern title';
                if (!(Number(formData.fullTimeMonthlyGross) > 0)) newErrors.fullTimeMonthlyGross = 'Enter the Monthly Gross after the internship';
            }
        }
        if (step === 3) {
            const grossError = validateMonthlyGross(formData.salary);
            if (grossError) newErrors.salary = grossError;
            else if (internForm && Number(formData.salary) > Number(formData.fullTimeMonthlyGross)) {
                newErrors.salary = `Higher than the Monthly Gross after the internship (₹${Number(formData.fullTimeMonthlyGross).toLocaleString('en-IN')})`;
            }
            if (!formData.annualCtc || formData.annualCtc <= 0) newErrors.annualCtc = 'Annual CTC required';
            else {
                const ctcVsGrossError = validateCtcAgainstGross(formData.annualCtc, formData.salary, ctcOpts);
                if (ctcVsGrossError) newErrors.annualCtc = ctcVsGrossError;
            }
            if (!formData.taxRegime) newErrors.taxRegime = 'Tax regime required';
        }
        // PAN, Aadhaar and bank details are payroll-BLOCKING, not nice-to-have: no account +
        // IFSC means no NEFT line in the bank file, no PAN means no TDS reporting or
        // Form 16, and Aadhaar is required for statutory identity.
        if (step === 4) {
            const panError = validatePan(formData.panNumber);
            if (panError) newErrors.panNumber = panError;
            const bankNameError = validateBankName(formData.bankName);
            if (bankNameError) newErrors.bankName = bankNameError;
            const accountError = validateBankAccount(formData.bankAccountNumber);
            if (accountError) newErrors.bankAccountNumber = accountError;
            const ifscError = validateIfsc(formData.ifscCode, { bankName: formData.bankName });
            if (ifscError) newErrors.ifscCode = ifscError;
            const aadhaarError = validateAadhaar(formData.aadhaarNumber, { required: true });
            if (aadhaarError) newErrors.aadhaarNumber = aadhaarError;
            const esiError = validateEsi(formData.esiNumber);
            if (esiError) newErrors.esiNumber = esiError;
        }
        if (step === 5) {
            const contactNameError = validateEmergencyContactName(formData.emergencyContactName);
            if (contactNameError) newErrors.emergencyContactName = contactNameError;
            const contactPhoneError = validateEmergencyContactPhone(formData.emergencyContactPhone);
            if (contactPhoneError) newErrors.emergencyContactPhone = contactPhoneError;
            if (!formData.relationship) newErrors.relationship = 'Relationship is required';
        }
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleNext = () => {
        if (validateStep(currentStep)) setCurrentStep(prev => Math.min(prev + 1, 6));
    };

    const handlePrevious = () => setCurrentStep(prev => Math.max(prev - 1, 1));

    const handleSubmit = async () => {
        if (!validateStep(currentStep)) return;
        setLoading(true);
        try {
            const payload = {
                firstName: formData.firstName.trim(),
                lastName: formData.lastName.trim(),
                name: fullName,
                email: formData.email,
                phone: formData.phone,
                dateOfBirth: formData.dateOfBirth || null,
                gender: formData.gender,
                maritalStatus: formData.maritalStatus || null,
                nationality: formData.nationality || 'Indian',
                bloodGroup: formData.bloodGroup,
                address: [formData.address, formData.city, formData.state, formData.pincode].filter(Boolean).join(', '),
                department: formData.department,
                designation: formData.designation,
                joinDate: formData.joinDate || null,
                employmentType: formData.employmentType,
                workLocation: formData.workLocation,
                workState: formData.workState,
                reportingManager: formData.reportingManager,
                // The probation length chosen on the form (0 = not applicable) and the day it ends, counted from the date of
                // joining for everyone; an intern also has the internship, and the role and pay that follow it.
                probationEndDate: probationEnd || null,
                probationMonths: Number(formData.probationMonths),
                internshipMonths: internForm ? Number(formData.internshipMonths) || DEFAULT_INTERNSHIP_MONTHS : null,
                fullTimeDesignation: internForm ? formData.fullTimeDesignation.trim() : null,
                fullTimeMonthlyGross: internForm ? Number(formData.fullTimeMonthlyGross) : null,
                pfNumber: formData.pfNumber,
                uan: formData.uan,
                salary: formData.salary ? parseFloat(formData.salary) : null,
                annualCtc: formData.annualCtc ? parseFloat(formData.annualCtc) : null,
                taxRegime: formData.taxRegime,
                variablePayPct: formData.variablePayPct ? parseFloat(formData.variablePayPct) : null,
                aadhaarNumber: formData.aadhaarNumber,
                panNumber: formData.panNumber,
                bankName: formData.bankName,
                bankAccountNumber: formData.bankAccountNumber,
                ifscCode: formData.ifscCode,
                accountType: formData.accountType,
                esiNumber: formData.esiNumber || null,
                emergencyContactName: formData.emergencyContactName,
                emergencyContactPhone: formData.emergencyContactPhone,
                emergencyContact: formData.emergencyContactPhone, // legacy field
                relationship: formData.relationship,
                // No Status field in this wizard — the backend derives Probation vs
                // Active from the probation's end (see EmployeeService.create: probationMonths 0 means Active from day one).
            };

            const response = await api.post('/employees', payload);
            onAdd(response.data);
            // Fresher onboarding feedback: tell the admin whether the temporary
            // credentials were emailed; surface the temp password ONLY when the
            // mail failed so it can be handed over manually.
            // Every provisioning outcome is now reported distinctly. The old catch-all
            // `else` said "added successfully!" for an employee who received no login
            // and no email whatsoever — which is exactly why the skipped provisioning
            // went unnoticed.
            const d = response.data || {};
            switch (d.provisionStatus) {
                case 'CREATED':
                    if (d.credentialsEmailSent) {
                        toast.success(`Employee ${fullName} added — temporary login credentials emailed to ${formData.email}.`, { duration: 6000 });
                    } else {
                        toast.warning(
                            `Employee added, but the credentials email FAILED. Share manually — username: ${d.provisionedUsername}, temporary password: ${d.tempPassword}`,
                            { duration: 15000 }
                        );
                    }
                    break;
                case 'LINKED_EXISTING':
                    toast.warning(`Employee ${fullName} added. ${d.provisionMessage}`, { duration: 15000 });
                    break;
                default:
                    toast.error(
                        `Employee ${fullName} was added, but NO login was created. `
                        + (d.provisionMessage || 'Cause unknown — check the server log.'),
                        { duration: 15000 }
                    );
            }
            onClose();
        } catch (err) {
            const msg = err.response?.data?.message || err.response?.data || 'Failed to add employee';
            toast.error(typeof msg === 'string' ? msg : 'Failed to add employee');
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    const inputStyle = (field) => ({
        ...w.input,
        borderColor: errors[field] ? C.red : C.border,
    });
    const focusOff = (field) => (e) => {
        e.target.style.borderColor = errors[field] ? C.red : C.border;
        e.target.style.boxShadow = 'none';
    };
    const stepState = (n) => (currentStep > n ? 'done' : currentStep === n ? 'active' : 'todo');

    return (
        <div style={w.overlay}>
            <div style={w.modal}>
                <div style={w.header}>
                    <h2 style={w.title}>Add New Employee</h2>
                    <button onClick={onClose} style={w.closeBtn}>
                        <span className="material-icons" style={{ fontSize: 22 }}>close</span>
                    </button>
                </div>

                {/* Brand gradient hairline between header and steps */}
                <div style={w.hairline} />

                {/* Progress Steps */}
                <div style={w.steps}>
                    {steps.map(step => {
                        const state = stepState(step.number);
                        return (
                            <div key={step.number} style={w.step(state)}>
                                <div style={w.stepIcon(state)}>
                                    <span className="material-icons" style={{ fontSize: 17 }}>{currentStep > step.number ? 'check' : step.icon}</span>
                                </div>
                                <span style={w.stepTitle(state)}>{step.title}</span>
                            </div>
                        );
                    })}
                </div>

                <div style={w.content}>
                    {/* ───── STEP 1: Personal ───── */}
                    {currentStep === 1 && (
                        <div>
                            <h3 style={w.sectionH3}>Personal Information</h3>
                            <div style={w.grid}>
                                <div style={w.group}>
                                    <label style={w.label}>First Name *</label>
                                    <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} maxLength={35} placeholder="e.g. Rahul" style={inputStyle('firstName')} onFocus={focusOn} onBlur={handleNameBlur('firstName')} />
                                    {errors.firstName
                                        ? <span style={w.error}>{errors.firstName}</span>
                                        : <small style={w.hint}>Letters, spaces, hyphens and apostrophes only.</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Last Name *</label>
                                    <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} maxLength={35} placeholder="e.g. Sharma (surname)" style={inputStyle('lastName')} onFocus={focusOn} onBlur={handleNameBlur('lastName')} />
                                    {errors.lastName
                                        ? <span style={w.error}>{errors.lastName}</span>
                                        : <small style={w.hint}>Surname. 35 characters at most with the first name.</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Employee ID</label>
                                    <input type="text" readOnly aria-label="Employee ID" value={nextId} placeholder="Made from the name" style={{ ...w.input, background: C.bg, color: C.muted, cursor: 'default' }} />
                                    <small style={w.hint}>Made from the initials and the next serial.</small>
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Email *</label>
                                    <input type="email" name="email" value={formData.email} onChange={handleChange} maxLength={100} placeholder="rahul@oryfolks.com" style={inputStyle('email')} onFocus={focusOn} onBlur={focusOff('email')} />
                                    {errors.email && <span style={w.error}>{errors.email}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Phone *</label>
                                    <input type="tel" inputMode="numeric" name="phone" value={formData.phone} onChange={handleChange} maxLength={10} placeholder="9876543210" style={inputStyle('phone')} onFocus={focusOn} onBlur={focusOff('phone')} />
                                    {errors.phone
                                        ? <span style={w.error}>{errors.phone}</span>
                                        : <small style={w.hint}>10 digits starting with 6–9.</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Date of Birth *</label>
                                    <input type="date" name="dateOfBirth" value={formData.dateOfBirth} onChange={handleChange} min={dateMinISO()} max={dobMaxISO()} style={inputStyle('dateOfBirth')} onFocus={focusOn} onBlur={focusOff('dateOfBirth')} />
                                    {errors.dateOfBirth
                                        ? <span style={w.error}>{errors.dateOfBirth}</span>
                                        : <small style={w.hint}>Must be at least 18 years old.</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Gender *</label>
                                    <select name="gender" value={formData.gender} onChange={handleChange} style={{ ...inputStyle('gender'), cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('gender')}>
                                        <option value="">Select Gender</option>
                                        <option value="Male">Male</option>
                                        <option value="Female">Female</option>
                                        <option value="Other">Other</option>
                                    </select>
                                    {errors.gender && <span style={w.error}>{errors.gender}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Marital Status</label>
                                    <select name="maritalStatus" value={formData.maritalStatus} onChange={handleChange} style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('maritalStatus')}>
                                        <option value="">Select</option>
                                        <option value="Single">Single</option>
                                        <option value="Married">Married</option>
                                        <option value="Divorced">Divorced</option>
                                        <option value="Widowed">Widowed</option>
                                    </select>
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Nationality *</label>
                                    <select name="nationality" value={formData.nationality} onChange={handleChange} style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('nationality')}>
                                        <option value="Indian">Indian</option>
                                        <option value="NRI">NRI</option>
                                        <option value="Foreign National">Foreign National</option>
                                    </select>
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Blood Group</label>
                                    <select name="bloodGroup" value={formData.bloodGroup} onChange={handleChange} style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('bloodGroup')}>
                                        <option value="">Select</option>
                                        {BLOOD_GROUPS.map(bg => (
                                            <option key={bg} value={bg}>{bg}</option>
                                        ))}
                                    </select>
                                </div>
                                <div style={{ ...w.group, gridColumn: '1 / -1' }}>
                                    <label style={w.label}>Street Address *</label>
                                    <input type="text" name="address" value={formData.address} onChange={handleChange} maxLength={250} placeholder="Street Address" style={inputStyle('address')} onFocus={focusOn} onBlur={focusOff('address')} />
                                    {errors.address && <span style={w.error}>{errors.address}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>City *</label>
                                    <input type="text" name="city" value={formData.city} onChange={handleChange} maxLength={50} placeholder="City" style={inputStyle('city')} onFocus={focusOn} onBlur={focusOff('city')} />
                                    {errors.city && <span style={w.error}>{errors.city}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>State *</label>
                                    <select name="state" value={formData.state} onChange={handleChange} style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('state')}>
                                        <option value="">Select State</option>
                                        {INDIAN_STATES.map(s => (
                                            <option key={s} value={s}>{s}</option>
                                        ))}
                                    </select>
                                    {errors.state && <span style={w.error}>{errors.state}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Pincode *</label>
                                    <input type="text" inputMode="numeric" name="pincode" value={formData.pincode} onChange={handleChange} maxLength={6} placeholder="560001" style={inputStyle('pincode')} onFocus={focusOn} onBlur={focusOff('pincode')} />
                                    {errors.pincode
                                        ? <span style={w.error}>{errors.pincode}</span>
                                        : <small style={w.hint}>Exactly 6 digits.</small>}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ───── STEP 2: Professional ───── */}
                    {currentStep === 2 && (
                        <div>
                            <h3 style={w.sectionH3}>Professional Information</h3>
                            <div style={w.grid}>
                                <div style={w.group}>
                                    <label style={w.label}>Department *</label>
                                    <select name="department" value={formData.department} onChange={handleChange} style={{ ...inputStyle('department'), cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('department')}>
                                        <option value="">Select Department</option>
                                        {['Engineering','Sales','Marketing','Human Resources','Finance','Operations','Design','Product','Legal','Support','Management'].map(d => (
                                            <option key={d} value={d}>{d}</option>
                                        ))}
                                    </select>
                                    {errors.department && <span style={w.error}>{errors.department}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Designation *</label>
                                    <input type="text" name="designation" value={formData.designation} onChange={handleChange} maxLength={100} placeholder="e.g. Senior Software Engineer" style={inputStyle('designation')} onFocus={focusOn} onBlur={focusOff('designation')} />
                                    {errors.designation && <span style={w.error}>{errors.designation}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Employment Type *</label>
                                    <select name="employmentType" value={formData.employmentType} onChange={handleChange} style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('employmentType')}>
                                        <option value="Full-Time">Full-Time</option>
                                        <option value="Part-Time">Part-Time</option>
                                        <option value="Contract">Contract</option>
                                        <option value="Intern">Intern</option>
                                        <option value="Consultant">Consultant</option>
                                    </select>
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Date of Joining *</label>
                                    <input
                                        type="date"
                                        name="joinDate"
                                        value={formData.joinDate}
                                        min={dateMinISO()}
                                        max={joinDateMaxISO()}
                                        onChange={(e) => {
                                            const joinDate = e.target.value;
                                            // Live, not just on "Next" — same reasoning as Date of Birth: a
                                            // malformed year from the native picker should surface immediately.
                                            setFormData(prev => ({ ...prev, joinDate }));
                                            setErrors(prev => ({ ...prev, joinDate: validateJoinDate(joinDate, formData.dateOfBirth) }));
                                        }}
                                        style={inputStyle('joinDate')}
                                        onFocus={focusOn} onBlur={focusOff('joinDate')}
                                    />
                                    {errors.joinDate && <span style={w.error}>{errors.joinDate}</span>}
                                </div>
                                {internForm ? (
                                    <>
                                        <div style={w.group}>
                                            <label style={w.label} htmlFor="internshipMonths">Internship Duration *</label>
                                            <select id="internshipMonths" name="internshipMonths" value={formData.internshipMonths}
                                                onChange={(e) => setFormData(prev => ({ ...prev, internshipMonths: Number(e.target.value) }))}
                                                style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('internshipMonths')}>
                                                {INTERNSHIP_MONTHS.map(n => <option key={n} value={n}>{monthsLabel(n)}</option>)}
                                            </select>
                                            <small style={w.hint} data-testid="internship-hint">
                                                {formData.joinDate
                                                    ? `Ends on ${dayText(endOfPeriod(formData.joinDate, formData.internshipMonths))}.`
                                                    : 'Counted from the date of joining.'}
                                            </small>
                                        </div>
                                        <div style={w.group}>
                                            <label style={w.label} htmlFor="fullTimeDesignation">Role after internship *</label>
                                            <input id="fullTimeDesignation" type="text" name="fullTimeDesignation" value={formData.fullTimeDesignation}
                                                onChange={handleChange} maxLength={150} placeholder="e.g. Software Engineer"
                                                style={inputStyle('fullTimeDesignation')} onFocus={focusOn} onBlur={focusOff('fullTimeDesignation')} />
                                            {errors.fullTimeDesignation && <span style={w.error}>{errors.fullTimeDesignation}</span>}
                                        </div>
                                        <div style={w.group}>
                                            <label style={w.label} htmlFor="fullTimeMonthlyGross">Gross after internship (₹) *</label>
                                            <input id="fullTimeMonthlyGross" type="text" inputMode="numeric" name="fullTimeMonthlyGross" value={formData.fullTimeMonthlyGross}
                                                onChange={(e) => {
                                                    const raw = e.target.value.replace(/\D/g, '').slice(0, 8);
                                                    setFormData(prev => ({ ...prev, fullTimeMonthlyGross: raw }));
                                                    setErrors(prev => ({ ...prev, fullTimeMonthlyGross: '' }));
                                                }}
                                                style={inputStyle('fullTimeMonthlyGross')} onFocus={focusOn} onBlur={focusOff('fullTimeMonthlyGross')} />
                                            {errors.fullTimeMonthlyGross
                                                ? <span style={w.error}>{errors.fullTimeMonthlyGross}</span>
                                                : <small style={w.hint} data-testid="full-time-hint">They move to this role and pay by themselves when the internship ends.</small>}
                                        </div>
                                    </>
                                ) : null}
                                <div style={w.group}>
                                    <label style={w.label} htmlFor="probationMonths">Probation Period</label>
                                    <select id="probationMonths" name="probationMonths" value={formData.probationMonths}
                                        onChange={(e) => setFormData(prev => ({ ...prev, probationMonths: Number(e.target.value) }))}
                                        style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('probationMonths')}>
                                        {PROBATION_MONTHS.map(n => <option key={n} value={n}>{probationLabel(n)}</option>)}
                                    </select>
                                    <small style={w.hint} data-testid="probation-hint">
                                        {internForm ? 'Runs alongside the internship, from the date of joining. ' : ''}{DEFAULT_PROBATION_MONTHS} months as default.
                                        {Number(formData.probationMonths) === 0
                                            ? ' No probation: Active from the date of joining.'
                                            : (probationEnd ? ` Ends on ${dayText(probationEnd)}.` : '')}
                                    </small>
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Work State * <small style={{ color: C.muted, textTransform: 'none' }}>(for PT calc)</small></label>
                                    <select name="workState" value={formData.workState} onChange={handleChange} style={{ ...inputStyle('workState'), cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('workState')}>
                                        <option value="">Select State</option>
                                        {INDIAN_STATES.map(s => (
                                            <option key={s} value={s}>{s}</option>
                                        ))}
                                    </select>
                                    {errors.workState && <span style={w.error}>{errors.workState}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Work Location *</label>
                                    <input type="text" name="workLocation" value={formData.workLocation} onChange={handleChange} placeholder="e.g. Bangalore Office" style={inputStyle('workLocation')} onFocus={focusOn} onBlur={focusOff('workLocation')} />
                                    {errors.workLocation && <span style={w.error}>{errors.workLocation}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Reporting Manager *</label>
                                    <select name="reportingManager" value={formData.reportingManager} onChange={handleChange} style={{ ...inputStyle('reportingManager'), cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('reportingManager')}>
                                        <option value="">Select reporting manager</option>
                                        {managers.map((mgr) => (
                                            <option key={mgr.email} value={mgr.email}>{managerLabel(mgr)}</option>
                                        ))}
                                    </select>
                                    {errors.reportingManager && <span style={w.error}>{errors.reportingManager}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>PF Number</label>
                                    <input type="text" name="pfNumber" value={formData.pfNumber} onChange={handleChange} maxLength={30} placeholder="e.g. MH/BAN/1234567" style={inputStyle('pfNumber')} onFocus={focusOn} onBlur={focusOff('pfNumber')} />
                                    {errors.pfNumber && <span style={w.error}>{errors.pfNumber}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>UAN</label>
                                    <input type="text" inputMode="numeric" name="uan" value={formData.uan} onChange={handleChange} maxLength={12} placeholder="12-digit UAN" style={inputStyle('uan')} onFocus={focusOn} onBlur={focusOff('uan')} />
                                    {errors.uan
                                        ? <span style={w.error}>{errors.uan}</span>
                                        : <small style={w.hint}>Exactly 12 digits.</small>}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ───── STEP 3: Salary ───── */}
                    {currentStep === 3 && (
                        <div>
                            <h3 style={w.sectionH3}>Salary Information</h3>
                            <div style={w.grid}>
                                <div style={w.group}>
                                    <label style={w.label}>Monthly Gross Salary *</label>
                                    <input
                                        type="number"
                                        name="salary"
                                        value={formData.salary}
                                        onChange={(e) => {
                                            const raw = e.target.value;
                                            const gross = parseFloat(raw);
                                            // the CTC this gross gives: gross × 12, as the table below shows
                                            setPayTypedLast('gross');
                                            setFormData(prev => ({
                                                ...prev,
                                                salary: raw,
                                                annualCtc: raw === '' || isNaN(gross) ? '' : annualCtcFor(gross, ctcOpts),
                                            }));
                                            if (errors.salary) setErrors(prev => ({ ...prev, salary: '' }));
                                        }}
                                        placeholder="e.g. 60000"
                                        style={{ ...inputStyle('salary'), fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' }}
                                        onFocus={focusOn} onBlur={focusOff('salary')}
                                    />
                                    {errors.salary && <span style={w.error}>{errors.salary}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Annual CTC *</label>
                                    <input type="number" name="annualCtc" value={formData.annualCtc} onChange={(e) => {
                                        // the gross this CTC gives: CTC / 12
                                        const raw = e.target.value;
                                        const ctc = parseFloat(raw);
                                        setPayTypedLast('ctc');
                                        setFormData(prev => ({
                                            ...prev,
                                            annualCtc: raw,
                                            salary: raw === '' || isNaN(ctc) || ctc <= 0 ? prev.salary : String(monthlyGrossForCtc(ctc, ctcOpts)),
                                        }));
                                        if (errors.annualCtc) setErrors(prev => ({ ...prev, annualCtc: '' }));
                                    }} placeholder="Worked out from the gross, or type it" style={{ ...inputStyle('annualCtc'), fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' }} onFocus={focusOn} onBlur={focusOff('annualCtc')} />
                                    {errors.annualCtc && <span style={w.error}>{errors.annualCtc}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Tax Regime *</label>
                                    <select name="taxRegime" value={formData.taxRegime} onChange={handleChange} style={{ ...inputStyle('taxRegime'), cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('taxRegime')}>
                                        <option value="New">New Regime (Default)</option>
                                        <option value="Old">Old Regime</option>
                                    </select>
                                    {errors.taxRegime && <span style={w.error}>{errors.taxRegime}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Variable Pay %</label>
                                    <input type="number" name="variablePayPct" value={formData.variablePayPct} onChange={handleChange} placeholder="e.g. 10" style={w.input} onFocus={focusOn} onBlur={focusOff('variablePayPct')} />
                                    <small style={w.hint}>Performance bonus % of fixed</small>
                                </div>
                                {formData.salary > 0 && (
                                    <div style={{ ...w.group, gridColumn: '1 / -1', background: C.greenL, padding: '16px', borderRadius: 12, border: `1px solid rgba(15,164,127,0.3)` }}>
                                        <div style={{ fontWeight: 700, color: C.green, marginBottom: 8, fontFamily: fonts.display, fontSize: '0.9rem' }}>Salary Preview</div>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: '0.85rem', color: C.textMid }}>
                                            <span>Gross Monthly: <strong style={{ fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums', color: C.text }}>₹{Number(formData.salary).toLocaleString('en-IN')}</strong></span>
                                            <span>Basic (40%): <strong style={{ fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums', color: C.text }}>₹{Math.round(formData.salary * 0.4).toLocaleString('en-IN')}</strong></span>
                                            <span>HRA (20% of gross): <strong style={{ fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums', color: C.text }}>₹{Math.round(formData.salary * 0.20).toLocaleString('en-IN')}</strong></span>
                                            <span>PF (12% of Basic, cap ₹1800): <strong style={{ fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums', color: C.text }}>₹{Math.min(Math.round(formData.salary * 0.4 * 0.12), 1800).toLocaleString('en-IN')}</strong></span>
                                        </div>
                                    </div>
                                )}
                                {formData.salary > 0 && (
                                    <div style={{ ...w.group, gridColumn: '1 / -1' }}>
                                        <div style={{ fontWeight: 700, color: C.text, marginBottom: 8, fontFamily: fonts.display, fontSize: '0.9rem' }}>Salary Structure &amp; Gross CTC</div>
                                        <SalaryStructureTable monthlyGross={formData.salary} employmentType={formData.employmentType} designation={formData.designation} />
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ───── STEP 4: Bank & ID ───── */}
                    {currentStep === 4 && (
                        <div>
                            <h3 style={w.sectionH3}>Bank & ID Document Information</h3>
                            <div style={w.grid}>
                                <div style={w.group}>
                                    <label style={w.label}>Aadhaar Number *</label>
                                    <input type="text" inputMode="numeric" name="aadhaarNumber" value={formData.aadhaarNumber} onChange={handleChange} maxLength={12} placeholder="12 digits, no spaces" style={inputStyle('aadhaarNumber')} onFocus={focusOn} onBlur={focusOff('aadhaarNumber')} />
                                    {errors.aadhaarNumber
                                        ? <span style={w.error}>{errors.aadhaarNumber}</span>
                                        : <small style={w.hint}>Exactly 12 digits, no spaces.</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>PAN Number *</label>
                                    <input type="text" name="panNumber" value={formData.panNumber} onChange={handleChange} maxLength={10} placeholder="ABCDE1234F" style={{ ...inputStyle('panNumber'), textTransform: 'uppercase' }}
                                        onFocus={focusOn} onBlur={focusOff('panNumber')} />
                                    {errors.panNumber
                                        ? <span style={w.error}>{errors.panNumber}</span>
                                        : <small style={w.hint}>10 characters (format: ABCDE1234F).</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Bank Name *</label>
                                    <input type="text" name="bankName" value={formData.bankName} onChange={handleChange} maxLength={100} placeholder="e.g. HDFC Bank" style={inputStyle('bankName')} onFocus={focusOn} onBlur={focusOff('bankName')} />
                                    {errors.bankName && <span style={w.error}>{errors.bankName}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Bank Account Number *</label>
                                    <input type="text" inputMode="numeric" name="bankAccountNumber" value={formData.bankAccountNumber} onChange={handleChange} maxLength={18} placeholder="9 to 18 digits (e.g. 5010012345678923)" style={inputStyle('bankAccountNumber')} onFocus={focusOn} onBlur={focusOff('bankAccountNumber')} />
                                    {errors.bankAccountNumber
                                        ? <span style={w.error}>{errors.bankAccountNumber}</span>
                                        : <small style={w.hint}>9 to 18 digits (numbers only, no spaces).</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>IFSC Code *</label>
                                    <input type="text" name="ifscCode" value={formData.ifscCode} onChange={handleChange} maxLength={11} placeholder={ifscExample(formData.bankName)} style={{ ...inputStyle('ifscCode'), textTransform: 'uppercase' }}
                                        onFocus={focusOn} onBlur={focusOff('ifscCode')} />
                                    {errors.ifscCode
                                        ? <span style={w.error}>{errors.ifscCode}</span>
                                        : <small style={w.hint}>11-character IFSC code. Example: {ifscExample(formData.bankName)}</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Account Type</label>
                                    <select name="accountType" value={formData.accountType} onChange={handleChange} style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('accountType')}>
                                        <option value="Savings">Savings</option>
                                        <option value="Current">Current</option>
                                        <option value="Salary">Salary</option>
                                    </select>
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>ESI Number</label>
                                    <input type="text" inputMode="numeric" name="esiNumber" value={formData.esiNumber} onChange={handleChange} maxLength={10} placeholder="e.g. 1234567890" style={inputStyle('esiNumber')} onFocus={focusOn} onBlur={focusOff('esiNumber')} />
                                    {errors.esiNumber
                                        ? <span style={w.error}>{errors.esiNumber}</span>
                                        : <small style={w.hint}>ESI is disabled company-wide — captured for future use. 10 digits if provided.</small>}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ───── STEP 5: Emergency ───── */}
                    {currentStep === 5 && (
                        <div>
                            <h3 style={w.sectionH3}>Emergency Contact</h3>
                            <div style={w.grid}>
                                <div style={w.group}>
                                    <label style={w.label}>Contact Name *</label>
                                    <input type="text" name="emergencyContactName" value={formData.emergencyContactName} onChange={handleChange} maxLength={35} placeholder="e.g. Sunitha Kumar" style={inputStyle('emergencyContactName')} onFocus={focusOn} onBlur={handleNameBlur('emergencyContactName')} />
                                    {errors.emergencyContactName && <span style={w.error}>{errors.emergencyContactName}</span>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Contact Phone *</label>
                                    <input type="tel" inputMode="numeric" name="emergencyContactPhone" value={formData.emergencyContactPhone} onChange={handleChange} maxLength={10} placeholder="10-digit mobile (numbers only)" style={inputStyle('emergencyContactPhone')} onFocus={focusOn} onBlur={focusOff('emergencyContactPhone')} />
                                    {errors.emergencyContactPhone
                                        ? <span style={w.error}>{errors.emergencyContactPhone}</span>
                                        : <small style={w.hint}>10 digits starting with 6–9 (numbers only, no alphabets/spaces).</small>}
                                </div>
                                <div style={w.group}>
                                    <label style={w.label}>Relationship *</label>
                                    <select name="relationship" value={formData.relationship} onChange={handleChange} style={{ ...w.input, cursor: 'pointer' }} onFocus={focusOn} onBlur={focusOff('relationship')}>
                                        <option value="">Select</option>
                                        <option value="Spouse">Spouse</option>
                                        <option value="Father">Father</option>
                                        <option value="Mother">Mother</option>
                                        <option value="Parent">Parent</option>
                                        <option value="Sibling">Sibling</option>
                                        <option value="Child">Child</option>
                                        <option value="Friend">Friend</option>
                                        <option value="Other">Other</option>
                                    </select>
                                    {errors.relationship && <span style={w.error}>{errors.relationship}</span>}
                                </div>
                            </div>
                            <div style={{ marginTop: 16, padding: '12px 14px', background: C.greenL, borderRadius: 10, fontSize: '0.8rem', color: C.green, border: '1px solid rgba(15,164,127,0.3)' }}>
                                On submit, a login account is created and temporary credentials are emailed. If this
                                person already signed up themselves, their existing login is linked instead and no new
                                password is issued — you'll be told which happened.
                            </div>
                        </div>
                    )}

                    {/* ───── STEP 6: Review & Submit (fresher onboarding) ─────
                        The admin reviews EVERYTHING once before submitting; on submit
                        the account is provisioned and temporary credentials are
                        emailed to the employee. */}
                    {currentStep === 6 && (
                        <div>
                            <h3 style={w.sectionH3}>Review Everything Before Submitting</h3>
                            {[
                                ['Personal Info', [
                                    ['First Name', formData.firstName], ['Last Name', formData.lastName], ['Email', formData.email], ['Phone', formData.phone],
                                    ['Date of Birth', formData.dateOfBirth], ['Gender', formData.gender],
                                    ['Marital Status', formData.maritalStatus], ['Nationality', formData.nationality],
                                    ['Blood Group', formData.bloodGroup],
                                    ['Address', [formData.address, formData.city, formData.state, formData.pincode].filter(Boolean).join(', ')],
                                ]],
                                ['Professional', [
                                    ['Employee ID', nextId || '(made when saved)'],
                                    ['Department', formData.department], ['Designation', formData.designation],
                                    ['Employment Type', formData.employmentType],
                                    ['Join Date', formData.joinDate],
                                    ...(internForm
                                        ? [['Internship', `${monthsLabel(formData.internshipMonths)}${formData.joinDate ? ` · ends ${dayText(endOfPeriod(formData.joinDate, formData.internshipMonths))}` : ''}`],
                                           ['After internship', `${formData.fullTimeDesignation} · ₹${Number(formData.fullTimeMonthlyGross || 0).toLocaleString('en-IN')} a month`]]
                                        : []),
                                    ['Probation', Number(formData.probationMonths) === 0
                                        ? probationLabel(0)
                                        : `${monthsLabel(formData.probationMonths)}${probationEnd ? ` · ends ${dayText(probationEnd)}` : ''}`],
                                    ['Work State', formData.workState], ['Work Location', formData.workLocation],
                                    ['Reporting Manager', formData.reportingManager],
                                ]],
                                ['Salary', [
                                    ['Monthly Gross', formData.salary ? '₹' + Number(formData.salary).toLocaleString('en-IN') : ''],
                                    ['Annual CTC', formData.annualCtc ? '₹' + Number(formData.annualCtc).toLocaleString('en-IN') : ''],
                                    ['Tax Regime', formData.taxRegime],
                                    ['Variable Pay %', formData.variablePayPct ? `${formData.variablePayPct}%` : ''],
                                ]],
                                ['Bank & ID', [
                                    ['Bank Name', formData.bankName], ['Account No', formData.bankAccountNumber],
                                    ['IFSC', formData.ifscCode], ['Account Type', formData.accountType],
                                    ['PAN', formData.panNumber], ['Aadhaar', formData.aadhaarNumber],
                                    ['UAN', formData.uan], ['PF Number', formData.pfNumber],
                                    ['ESI Number', formData.esiNumber],
                                ]],
                                ['Emergency', [
                                    ['Contact Name', formData.emergencyContactName],
                                    ['Contact Phone', formData.emergencyContactPhone],
                                    ['Relationship', formData.relationship],
                                ]],
                            ].map(([section, rows]) => (
                                <div key={section} style={{ marginBottom: 14, border: '1px solid var(--color-hairline, #e2e8f0)', borderRadius: 12, overflow: 'hidden' }}>
                                    <div style={{ padding: '8px 14px', background: 'var(--color-surface-sunken, #f8fafc)', fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--color-ink-muted, #64748b)' }}>{section}</div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '6px 18px', padding: '10px 14px' }}>
                                        {/* No undefined-filter here on purpose: it silently HID rows whose
                                            formData key was misspelled (dob / accountNumber / uanNumber all
                                            vanished rather than showing empty). Every row now renders, so a
                                            future typo shows up as a permanent "—" instead of disappearing. */}
                                        {rows.map(([label, value]) => (
                                            <div key={label} style={{ fontSize: '0.82rem' }}>
                                                <span style={{ color: 'var(--color-ink-muted, #64748b)' }}>{label}: </span>
                                                <span style={{ fontWeight: 600, color: 'var(--color-ink, #0f172a)' }}>{value || '—'}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                            <div style={{ padding: '12px 14px', background: C.greenL, borderRadius: 10, fontSize: '0.8rem', color: C.green, border: '1px solid rgba(15,164,127,0.3)' }}>
                                On submit, a login account is created and <strong>temporary credentials are emailed to {formData.email || 'the employee'}</strong>.
                                Their first login will require setting a strong personal password.
                            </div>
                        </div>
                    )}
                </div>

                <div style={w.footer}>
                    <Button variant="ghost" onClick={handlePrevious} disabled={currentStep === 1} style={{ opacity: currentStep === 1 ? 0.5 : 1 }}>
                        ← Previous
                    </Button>
                    {currentStep < 6 ? (
                        <Button variant="primary" onClick={handleNext}>
                            {currentStep === 5 ? 'Review →' : 'Next →'}
                        </Button>
                    ) : (
                        <Button variant="cta" onClick={handleSubmit} disabled={loading} style={{ opacity: loading ? 0.7 : 1 }}>
                            {loading ? 'Submitting…' : 'Confirm & Create Employee'}
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AddEmployeeWizard;
