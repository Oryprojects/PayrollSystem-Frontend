import { formatCalendarDate } from '../../utils/dateTime';
import React from 'react';
import styles from './PayslipTemplate.module.css';
import { numberToWords } from '../../utils/numberToWords';
import oryfolksLogo from '../../assets/oryfolks-logo.jpg';

const fmt = (val) =>
    new Intl.NumberFormat('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(parseFloat(val) || 0);


const PayslipTemplate = ({ data = {}, company = {} }) => {
    if (!data || !company) return null;

    // ── Normalise employee info from either shape ───────────────────────────
    const emp = data.employeeInfo || {};
    const period = data.payPeriod || {};

    // Support both {employeeInfo: {name}} and flat {employeeName} (from backend Payslip)
    const empName        = emp.name        || data.employeeName  || '—';
    const empId          = emp.id          || emp.employeeId     || data.employeeId || '—';
    const designation    = emp.designation || emp.role           || data.designation || '—';
    const department     = emp.department  || data.department    || '—';
    const pfNumber       = emp.pfNumber    || data.pfNumber      || 'N/A';
    const panNumber      = emp.panNumber   || data.panNumber     || 'N/A';
    const uanNumber      = emp.uanNumber   || data.uanNumber     || 'N/A';
    const bankName       = emp.bankName    || data.bankName      || 'N/A';
    const accountNo      = emp.accountNo   || emp.accountNumber  || data.bankAccountNumber || 'N/A';
    const joiningDate    = emp.joiningDate || emp.joinDate       || data.joinDate   || '—';

    // ── Masking helpers for statutory numbers ───────────────────────────────
    const maskPAN = (v) => {
        if (!v || v === 'N/A' || v === '—') return v;
        const s = String(v).trim().toUpperCase();
        // PAN format: AAAAA9999A (10 chars). Mask the 4 middle digits.
        if (s.length === 10) return s.slice(0, 5) + 'XXXX' + s.slice(9);
        // Fallback for non-standard length
        if (s.length > 4)    return s.slice(0, 2) + 'X'.repeat(s.length - 3) + s.slice(-1);
        return s;
    };
    const maskPF = (v) => {
        if (!v || v === 'N/A' || v === '—') return v;
        const parts = String(v).split('/');
        if (parts.length >= 4) return `${parts[0]}/${parts[1]}/XXXXX/XXXXX`;
        if (parts.length === 3) return `${parts[0]}/${parts[1]}/XXXXX`;
        const s = String(v);
        return s.length > 6 ? s.slice(0, 3) + 'X'.repeat(s.length - 6) + s.slice(-3) : s;
    };
    const maskUAN = (v) => {
        if (!v || v === 'N/A' || v === '—') return v;
        const s = String(v).trim();
        // Show only last 4 digits
        return s.length > 4 ? 'X'.repeat(s.length - 4) + s.slice(-4) : s;
    };

    // Format joining date to dd-MMM-yyyy if it looks like ISO (2020-01-15)
    const fmtDate = (d) => {
        if (!d || d === '—') return '—';
        try {
            const text = formatCalendarDate(d, { day: '2-digit', month: 'short', year: 'numeric' }, 'en-GB');
            if (!text || /invalid/i.test(text)) return d;
            return text.replace(/ /g, '-');
        } catch { return d; }
    };

    // ── Field visibility config ─────────────────────────────────────────────
    const fieldConfig = data.fieldConfig || {};
    const empFC = fieldConfig.empInfo || {};
    const payFC = fieldConfig.payInfo || {};
    const show  = (cfg, key) => cfg[key]?.visible !== false;

    // ── Payment info ────────────────────────────────────────────────────────
    const payPeriodLabel = period.periodLabel || emp.payPeriod   || data.month     || '—';
    const payDate        = data.payDate
        ? fmtDate(data.payDate)
        : (emp.payDate || '—');
    const workingDays    = period.workedDays   ?? period.totalDays ?? data.workingDays ?? '—';
    const lopDays        = data.lopDays        ?? period.absentDays ?? 0;
    const taxRegime      = data.taxRegime || emp.taxRegime || null;

    // ── Pull raw earnings from either flat map OR backend Payslip fields ────
    const rawE = data.earnings?.breakdown || data.earnings || {};
    const g = (flatKey, ...bkKeys) => {
        // Try the flat map keys first
        for (const k of [flatKey, ...bkKeys]) {
            if (rawE[k] !== undefined && rawE[k] !== '') return parseFloat(rawE[k]) || 0;
        }
        // Fallback to backend Payslip direct fields
        for (const k of bkKeys) {
            if (data[k] !== undefined) return parseFloat(data[k]) || 0;
        }
        return 0;
    };

    const basicSalary   = g('Basic Salary',              'basicSalary');
    const hra           = g('House Rent Allowance (HRA)', 'hra');
    const da            = g('Dearness Allowance',         'da');
    const conveyance    = g('Conveyance Allowance',       'convenienceAllowance', 'conveyance');
    const medical       = g('Medical Allowance',          'medicalAllowance', 'medical');
    const special       = g('Special Allowance',          'specialAllowance');
    const performance   = g('Performance Allowances',     'performanceAllowance');
    const arrears       = g('Arrears',                    'arrears');
    const bonus         = g('Bonus',                      'bonus');

    // ── Pull raw deductions ─────────────────────────────────────────────────
    const rawD = data.deductions?.breakdown || data.deductions || {};
    const d_ = (flatKey, ...bkKeys) => {
        for (const k of [flatKey, ...bkKeys]) {
            if (rawD[k] !== undefined && rawD[k] !== '') return parseFloat(rawD[k]) || 0;
        }
        for (const k of bkKeys) {
            if (data[k] !== undefined) return parseFloat(data[k]) || 0;
        }
        return 0;
    };

    const pf             = d_('Provident Fund (PF)',            'pf');
    const pt             = d_('Professional Tax',               'professionalTax');
    const tds            = d_('Income Tax (TDS)',               'tds');
    const esi            = d_('Employee State Insurance (ESI)', 'esi');
    const healthIns      = d_('Health Insurance',               'healthInsurance');
    const lopAmount      = d_('Loss of Pay (LOP)',              'lop');

    // ── Row tables: use passed-in rows (dynamic mode) or fall back to hardcoded ─
    // data.earningRows / data.deductionRows are passed by PayslipDesignTab so that
    // any rename / add / remove made in the editor is reflected immediately.
    const earningRows = data.earningRows || [
        { label: 'Basic Salary',               amount: basicSalary },
        { label: 'House Rent Allowance (HRA)',  amount: hra },
        { label: 'Dearness Allowance',          amount: da },
        { label: 'Conveyance Allowance',        amount: conveyance },
        { label: 'Medical Allowance',           amount: medical },
        { label: 'Special Allowance',           amount: special },
        { label: 'Performance Allowances',      amount: performance },
        { label: 'Arrears',                     amount: arrears },
        { label: 'Bonus',                       amount: bonus },
    ];

    const deductionRows = data.deductionRows || [
        { label: 'Provident Fund (PF)',              amount: pf },
        { label: 'Professional Tax',                  amount: pt },
        { label: 'Income Tax (TDS)',                  amount: tds },
        { label: 'Employee State Insurance (ESI)',     amount: esi },
        { label: 'Health Insurance',                  amount: healthIns },
        { label: 'Loss of Pay (LOP)',                 amount: lopAmount },
    ];

    // Money arrives from the API as strings (BigDecimal serialised to avoid float drift) —
    // coerce with parseFloat. Net is taken as-is (it already reconciles: gross − deductions).
    const grossSalary     = data.grossSalary     != null ? parseFloat(data.grossSalary)
                            : earningRows.reduce((s, e) => s + e.amount, 0);
    const totalDeductions = data.totalDeductions != null ? parseFloat(data.totalDeductions)
                            : deductionRows.reduce((s, d) => s + d.amount, 0);
    const netPay          = data.netSalary != null || data.netPay != null
                            ? parseFloat(data.netSalary ?? data.netPay)
                            : Math.max(0, grossSalary - totalDeductions);

    const maxRows = Math.max(earningRows.length, deductionRows.length);

    return (
        <div className={styles.payslipPaper}>

            {/* ── Header ─────────────────────────────────────────────────────── */}
            <div className={styles.psHeaderContainer}>
                <div className={styles.psHeaderLeft}>
                    <div className={styles.psLogoFrame}>
                        <img
                            src="/payslip-logo.png"
                            alt={company.name || 'Ory Folks'}
                            className={styles.psLogo}
                            onError={(e) => {
                                // Permanent payslip logo not present yet → fall back to
                                // the configured / bundled company logo (once, no loop).
                                if (e.currentTarget.dataset.fb !== '1') {
                                    e.currentTarget.dataset.fb = '1';
                                    e.currentTarget.src = company.logo || oryfolksLogo;
                                }
                            }}
                        />
                    </div>
                    <div className={styles.psAddressBlock}>
                        {/* Letterhead company name — the value saved in Settings → General.
                            Must be rendered as TEXT, not assumed to be inside the logo image
                            (QA bug SET-001: renaming the company never showed on the payslip). */}
                        {company.name && (
                            <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', letterSpacing: '0.01em', marginBottom: 2 }}>
                                {company.name}
                            </div>
                        )}
                        {/* Registered address, two lines: street (line 1 + line 2), then
                            locality (City, State - Pincode, Country). Line 2 and the pincode
                            used to be dropped entirely (QA follow-up to SET-001). */}
                        <div className={styles.psAddressLine}>
                            <span className="material-icons" style={{ fontSize: '13px', color: '#64748b', marginTop: '1px' }}>location_on</span>
                            <span>
                                {[company.address || company.addressLine1, company.addressLine2].filter(Boolean).join(', ')}
                                {(company.city || company.state || company.pincode || company.country) && (
                                    <>
                                        {[company.address || company.addressLine1, company.addressLine2].filter(Boolean).length > 0 && <br />}
                                        {[
                                            company.city,
                                            company.state
                                                ? company.state + (company.pincode ? ' - ' + company.pincode : '')
                                                : company.pincode,
                                            company.country,
                                        ].filter(Boolean).join(', ')}
                                    </>
                                )}
                            </span>
                        </div>
                        <div className={styles.psContactLine}>
                            {company.phone && (
                                <span className={styles.psContactItem}>
                                    <span className="material-icons" style={{ fontSize: '12px' }}>phone</span>
                                    {company.phone}
                                </span>
                            )}
                            {company.email && (
                                <span className={styles.psContactItem}>
                                    <span className="material-icons" style={{ fontSize: '12px' }}>email</span>
                                    {company.email}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
                <div className={styles.psHeaderRight}>
                    <div className={styles.psTitleBlock}>
                        <div className={styles.psTitle}>PAYSLIP</div>
                        <div className={styles.psMonth}>{data.month || payPeriodLabel}</div>
                    </div>
                    <img
                        src="/iso-certified.png"
                        alt="ISO 27001:2022 Certified Company"
                        className={styles.psIsoBadge}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                </div>
            </div>

            <div className={styles.psDividerDark} />

            {/* ── Employee & Payment Info ─────────────────────────────────────── */}
            <div className={styles.psInfoSection}>

                {/* Left: Employee Info */}
                <div className={styles.psInfoCol}>
                    <div className={styles.psSectionHeader}>EMPLOYEE INFORMATION</div>
                    <div className={styles.psInfoGrid}>
                        {[
                            { key: 'name',        label: 'Employee Name:',   value: empName },
                            { key: 'empId',       label: 'Employee ID:',     value: empId },
                            { key: 'designation', label: 'Designation:',     value: designation },
                            { key: 'department',  label: 'Department:',      value: department },
                            { key: 'joiningDate', label: 'Date of Joining:', value: fmtDate(joiningDate) },
                            { key: 'panNumber',   label: 'PAN Number:',      value: maskPAN(panNumber) },
                            { key: 'pfNumber',    label: 'PF Number:',       value: maskPF(pfNumber) },
                            { key: 'uanNumber',   label: 'UAN Number:',      value: maskUAN(uanNumber) },
                        ].filter(r => show(empFC, r.key)).map(({ label, value }) => (
                            <React.Fragment key={label}>
                                <div className={styles.psInfoLabel}>{label}</div>
                                <div className={styles.psInfoValue}>{value}</div>
                            </React.Fragment>
                        ))}
                    </div>
                </div>

                {/* Right: Payment Info */}
                <div className={styles.psInfoCol}>
                    <div className={styles.psSectionHeader}>PAYMENT INFORMATION</div>
                    <div className={styles.psInfoGrid}>
                        {[
                            { key: 'payPeriod',   label: 'Pay Period:',   value: payPeriodLabel },
                            { key: 'payDate',     label: 'Pay Date:',     value: payDate },
                            // Labeled "Paid Days" (standard Indian payslip terminology, alongside
                            // "LOP Days") not "Working Days" — this field is the pay cycle's total
                            // calendar-day span (21st→20th, e.g. 31 for the Jul 21–Aug 20 cycle),
                            // the same figure used as the LOP divisor (CLAUDE.md §6.2), not an
                            // actual Mon–Fri/holiday-excluded count.
                            { key: 'workingDays', label: 'Paid Days:',    value: workingDays },
                            { key: 'lopDays',     label: 'LOP Days:',     value: lopDays },
                            { key: 'taxRegime',   label: 'Tax Regime:',   value: taxRegime === 'OLD_REGIME' ? 'Old Regime' : taxRegime === 'NEW_REGIME' ? 'New Regime' : '—' },
                            { key: 'bankName',    label: 'Bank Name:',    value: bankName },
                            { key: 'accountNo',   label: 'Account No:',   value: accountNo },
                        ].filter(r => show(payFC, r.key)).map(({ label, value }) => (
                            <React.Fragment key={label}>
                                <div className={styles.psInfoLabel}>{label}</div>
                                <div className={styles.psInfoValue}>{value}</div>
                            </React.Fragment>
                        ))}
                    </div>
                </div>
            </div>

            {/* ── Earnings & Deductions Table ─────────────────────────────────── */}
            <div className={styles.psTableContainer}>
                <table className={styles.psTable}>
                    <thead>
                        <tr>
                            <th>EARNINGS</th>
                            <th className={styles.rightAlign}>AMOUNT (₹)</th>
                            <th>DEDUCTIONS</th>
                            <th className={styles.rightAlign}>AMOUNT (₹)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {Array.from({ length: maxRows }).map((_, i) => {
                            const earn = earningRows[i];
                            const dedu = deductionRows[i];
                            return (
                                <tr key={i} className={styles.psTableRow}>
                                    <td className={styles.psEarnLabel}>{earn?.label || ''}</td>
                                    <td className={`${styles.rightAlign} ${earn?.amount === 0 ? styles.zeroAmount : ''}`}>
                                        {earn ? fmt(earn.amount) : ''}
                                    </td>
                                    <td className={styles.psDeduLabel}>{dedu?.label || ''}</td>
                                    <td className={`${styles.rightAlign} ${dedu?.amount === 0 ? styles.zeroAmount : ''}`}>
                                        {dedu ? fmt(dedu.amount) : ''}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr className={styles.psTableFooterRow}>
                            <td>GROSS EARNINGS</td>
                            <td className={styles.rightAlign}>₹ {fmt(grossSalary)}</td>
                            <td>TOTAL DEDUCTIONS</td>
                            <td className={styles.rightAlign}>₹ {fmt(totalDeductions)}</td>
                        </tr>
                    </tfoot>
                </table>

                {/* ── Net Pay ─────────────────────────────────────────────────── */}
                <div className={styles.psNetPayRow}>
                    <div className={styles.psNetPayLeft}>
                        <div className={styles.psNetPayLabel}>
                            NET PAY (Gross Earnings - Total Deductions)
                        </div>
                        <div className={styles.psNetPayWordsLabel}>AMOUNT IN WORDS</div>
                        <div className={styles.psNetPayWords}>
                            {numberToWords(Math.max(0, netPay))}
                        </div>
                    </div>
                    <div className={styles.psNetPayAmountBox}>
                        ₹ {fmt(Math.max(0, netPay))}
                    </div>
                </div>
            </div>

            <div className={styles.psFooterNote}>
                This is a system-generated payslip and does not require a signature.
            </div>
        </div>
    );
};

export default PayslipTemplate;
