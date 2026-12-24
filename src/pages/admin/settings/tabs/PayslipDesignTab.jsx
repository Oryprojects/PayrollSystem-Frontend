import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  FileText, User, Shield, Wallet, Eye, Pencil,
  Printer, Download, RefreshCw, Save, X, Check, AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../../services/api';
import tabStyles from './PayslipDesignTab.module.css';

import {
  MONTHS, YEARS, BANKS, DEPARTMENTS, EARN_SUGGESTIONS, DED_SUGGESTIONS,
  PAN_RE, UAN_RE, INIT_SNAP, INIT_FIELD_CONFIG,
} from './payslip-design/constants';
import {
  calcTDS, defaultCycleDays, paidDaysOf, getLastDayLabel, sumAmounts, doPrint,
} from './payslip-design/utils';
import ScaledPreview from './payslip-design/ScaledPreview';
import Section from './payslip-design/Section';
import DiscardModal from './payslip-design/DiscardModal';
import PayslipTemplate from '../../../../components/payroll/PayslipTemplate';
// ── Main component ────────────────────────────────────────────────────────────
export default function PayslipDesignTab({ settings: s, savedSettings }) {
  const [saved,        setSaved]        = useState(INIT_SNAP);
  const [draft,        setDraft]        = useState(INIT_SNAP);
  const [isDirty,      setIsDirty]      = useState(false);
  const [showDiscard,  setShowDiscard]  = useState(false);
  const [view,         setView]         = useState('edit');   // 'edit' | 'review'
  const [openSections, setOpenSections] = useState(
    () => new Set(['branding', 'employee', 'statutory', 'income', 'visibility'])
  );
  const printRef = useRef();

  // Calendar days of the selected pay month's cycle (weekends and holidays included). The 21st-to-20th span is the stand-in
  // until the server answers for the cycle in force, so a changed cycle shows up here too.
  const monthKey = `${draft.year}-${draft.monthIdx}`;
  const [fromServer, setFromServer] = useState({ key: null, days: null });
  useEffect(() => {
    let stale = false;
    api.get('/settings/pay-cycle/month', { params: { month: draft.monthIdx + 1, year: draft.year } })
      .then(({ data }) => { if (!stale && Number(data?.days) > 0) setFromServer({ key: monthKey, days: Number(data.days) }); })
      .catch(() => { /* keep the default span: this is a design preview */ });
    return () => { stale = true; };
  }, [draft.monthIdx, draft.year, monthKey]);
  const cycleDays = fromServer.key === monthKey ? fromServer.days : defaultCycleDays(draft.monthIdx, draft.year);

  const toggleSection = id => setOpenSections(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // ── Draft updaters ────────────────────────────────────────────────────────
  const upDraft = useCallback((fn) => {
    setDraft(p => fn(p));
    setIsDirty(true);
  }, []);

  const upEmp  = fn => upDraft(d => ({ ...d, emp: fn(d.emp) }));
  const upLogo = v  => upDraft(d => ({ ...d, logo: v }));

  const handleMonthYear = (monthIdx, year) => upDraft(d => ({
    ...d, monthIdx, year,
    emp: {
      ...d.emp,
      payPeriod:   `${MONTHS[monthIdx]} ${year}`,
      payDate:     getLastDayLabel(monthIdx, year),
    },
  }));

  const handleRegimeChange = useCallback((regime) => {
    upDraft(d => {
      const gross = sumAmounts(d.earnings);
      const tds   = calcTDS(gross, regime);
      return {
        ...d,
        emp:  { ...d.emp, taxRegime: regime },
        deds: d.deds.map(x => x.label === 'Income Tax (TDS)' ? { ...x, amount: String(tds) } : x),
      };
    });
  }, [upDraft]);

  const handleLopDaysChange = useCallback((newVal) => {
    upDraft(d => {
      const lopDays   = parseFloat(newVal) || 0;
      const gross     = sumAmounts(d.earnings);
      // One day of pay = gross / the cycle's calendar days (the same divisor the payroll uses), not the month's length.
      const lopAmt    = lopDays > 0 && gross > 0
        ? (gross / cycleDays * lopDays).toFixed(2)
        : '0';
      return {
        ...d,
        emp:  { ...d.emp, lopDays: newVal },
        deds: d.deds.map(x => x.label === 'Loss of Pay (LOP)' ? { ...x, amount: lopAmt } : x),
      };
    });
  }, [upDraft, cycleDays]);

  const toggleField = useCallback((section, key) => {
    upDraft(d => ({
      ...d,
      fieldConfig: {
        ...d.fieldConfig,
        [section]: {
          ...d.fieldConfig[section],
          [key]: { ...d.fieldConfig[section][key], visible: !d.fieldConfig[section][key].visible },
        },
      },
    }));
  }, [upDraft]);

  const handleEarnAmtChange = useCallback((id, newAmt) => {
    upDraft(d => {
      const newEarnings = d.earnings.map(e => e.id === id ? { ...e, amount: newAmt } : e);
      const newGross    = sumAmounts(newEarnings);
      const regime      = d.emp.taxRegime || 'NEW_REGIME';
      const newTds      = calcTDS(newGross, regime);
      const changedItem = d.earnings.find(e => e.id === id);
      let newDeds = d.deds.map(x =>
        x.label === 'Income Tax (TDS)' ? { ...x, amount: String(newTds) } : x
      );
      if (changedItem?.label === 'Basic Salary') {
        const basic = parseFloat(newAmt) || 0;
        const pfAmt = Math.min(Math.round(basic * 0.12), 1800);
        newDeds = newDeds.map(x =>
          x.label === 'Provident Fund (PF)' ? { ...x, amount: String(pfAmt) } : x
        );
      }
      return { ...d, earnings: newEarnings, deds: newDeds };
    });
  }, [upDraft]);

  const handleEarnLblChange = useCallback((id, newLabel) => {
    upDraft(d => ({
      ...d,
      earnings: d.earnings.map(e => e.id === id ? { ...e, label: newLabel } : e),
    }));
  }, [upDraft]);

  const handleDedChange = useCallback((id, field, val) => {
    upDraft(d => ({
      ...d,
      deds: d.deds.map(x => x.id === id ? { ...x, [field]: val } : x),
    }));
  }, [upDraft]);

  const addEarning    = () => upDraft(d => ({ ...d, earnings: [...d.earnings, { id: Date.now(), label: '', amount: '' }] }));
  const addDeduction  = () => upDraft(d => ({ ...d, deds:     [...d.deds,     { id: Date.now(), label: '', amount: '' }] }));
  const removeEarning = id => upDraft(d => ({ ...d, earnings: d.earnings.filter(e => e.id !== id) }));
  const removeDeduct  = id => upDraft(d => ({ ...d, deds:     d.deds.filter(x => x.id !== id)     }));

  // ── Actions ───────────────────────────────────────────────────────────────
  const handleSave = () => {
    setSaved(draft);
    setIsDirty(false);
    toast.success('Payslip design saved.');
  };

  const handleCancel = () => {
    if (isDirty) setShowDiscard(true);
  };

  const confirmDiscard = () => {
    setDraft(saved);
    setIsDirty(false);
    setShowDiscard(false);
    toast('Changes discarded.', { icon: '↩️' });
  };

  const handleReset = () => {
    setDraft(INIT_SNAP);
    setSaved(INIT_SNAP);
    setIsDirty(false);
    toast.success('Reset to defaults.');
  };

  const handleLogo = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => upLogo(reader.result);
    reader.readAsDataURL(file);
  };

  const handlePrint    = () => doPrint(printRef);
  const handleDownload = () => {
    toast('In the print dialog, choose "Save as PDF".', { icon: '💡', duration: 4000 });
    setTimeout(handlePrint, 600);
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const grossPay = sumAmounts(draft.earnings);
  const totDeds  = sumAmounts(draft.deds);
  const netPay   = Math.max(0, grossPay - totDeds);
  const panOk    = PAN_RE.test(draft.emp.panNumber);
  const uanOk    = UAN_RE.test(draft.emp.uanNumber);

  const buildData = snap => {
    const gross = sumAmounts(snap.earnings);
    const totD  = sumAmounts(snap.deds);
    return {
      earningRows:     snap.earnings.map(e => ({ label: e.label, amount: parseFloat(e.amount) || 0 })),
      deductionRows:   snap.deds.map(d => ({ label: d.label, amount: parseFloat(d.amount) || 0 })),
      grossSalary:     gross,
      totalDeductions: totD,
      netPay:          Math.max(0, gross - totD),
      month:           snap.emp.payPeriod,
      employeeInfo: {
        name:        snap.emp.name,
        id:          snap.emp.empId,
        designation: snap.emp.designation,
        department:  snap.emp.department,
        joiningDate: snap.emp.joiningDate,
        panNumber:   snap.emp.panNumber,
        pfNumber:    snap.emp.pfNumber,
        uanNumber:   snap.emp.uanNumber,
        bankName:    snap.emp.bankName,
        accountNo:   snap.emp.accountNo,
      },
      payPeriod:   { periodLabel: snap.emp.payPeriod, workedDays: paidDaysOf(cycleDays, snap.emp.lopDays) },
      lopDays:     snap.emp.lopDays,
      payDate:     snap.emp.payDate,
      taxRegime:   snap.emp.taxRegime || 'NEW_REGIME',
      fieldConfig: snap.fieldConfig || INIT_FIELD_CONFIG,
    };
  };

  // Company branding must reflect the last-SAVED General Settings, never the live
  // in-progress edit — General and Payslip Design share one `settings` object on
  // the parent page, so typing an unsaved Company Name change used to show up here
  // (and in the printed/"downloaded" PDF, which is just a browser print of this
  // same preview) before Save was ever clicked. `savedSettings` is the parent's
  // `originalSettings` snapshot, updated only on a successful save.
  const companySrc = savedSettings || s;
  const makeCompany = logo => ({
    logo,
    name:         companySrc?.companyName  || 'OryFolks Pvt. Ltd.',
    address:      companySrc?.address      || companySrc?.addressLine1 || 'D.No 25/11/123, Savithri Nagar 3rd Street',
    addressLine2: companySrc?.addressLine2 || 'Vedayapalem',
    city:         companySrc?.city         || 'Nellore',
    state:        companySrc?.stateName    || 'Andhra Pradesh',
    pincode:      companySrc?.pincode      || '524004',
    country:      companySrc?.country      || 'India',
    phone:        companySrc?.phone        || '+91 0861-4500024',
    email:        companySrc?.email        || 'hr@oryfolks.com',
  });

  const templateData    = buildData(draft);
  const templateCompany = makeCompany(draft.logo);

  return (
    <div className={tabStyles.designRoot}>

      {/* Hidden full-size print target */}
      <div ref={printRef} className={tabStyles.printHidden}>
        <PayslipTemplate data={templateData} company={templateCompany} />
      </div>

      {/* ── Toolbar ──────────────────────────────────────────────────────── */}
      <div className={tabStyles.toolbar}>
        <div className={tabStyles.toolbarLeft}>
          <span className={tabStyles.toolbarTitle}>Payslip Design</span>
          {/* Edit / Review view switch — keeps the editor and the payslip on separate pages */}
          <div className={tabStyles.viewSwitch} role="tablist">
            <button
              role="tab"
              aria-selected={view === 'edit'}
              className={`${tabStyles.viewSwitchBtn} ${view === 'edit' ? tabStyles.viewSwitchActive : ''}`}
              onClick={() => setView('edit')}
            >
              <Pencil size={13} /> Edit
            </button>
            <button
              role="tab"
              aria-selected={view === 'review'}
              className={`${tabStyles.viewSwitchBtn} ${view === 'review' ? tabStyles.viewSwitchActive : ''}`}
              onClick={() => setView('review')}
            >
              <Eye size={13} /> Review
            </button>
          </div>
        </div>
        <div className={tabStyles.toolbarRight}>
          {isDirty && (
            <span className={tabStyles.unsavedChip}>
              <span className={tabStyles.dirtyDot} /> Unsaved
            </span>
          )}
          <button className={tabStyles.cancelEditBtn} onClick={handleCancel} disabled={!isDirty}>
            <X size={14} /> Discard
          </button>
          <button className={tabStyles.saveBtn} onClick={handleSave} disabled={!isDirty}>
            <Save size={14} /> Save
          </button>
          <span className={tabStyles.toolbarDivider} />
          <button className={tabStyles.printBtn} onClick={handlePrint}>
            <Printer size={14} /> Print
          </button>
          <button className={tabStyles.dlBtn} onClick={handleDownload}>
            <Download size={14} /> PDF
          </button>
          <button className={tabStyles.resetIconBtn} onClick={handleReset} title="Reset to defaults">
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* ── Body: Edit page OR Review page (never side-by-side) ──────────── */}
      <div className={`${tabStyles.designBody} ${view === 'review' ? tabStyles.designBodyReview : tabStyles.designBodyEdit}`}>

        {/* ── Edit page: settings accordion ────────────────────────────── */}
        {view === 'edit' && (
        <div className={tabStyles.settingsPanel}>

          {/* 01 Branding & Period */}
          <Section icon={FileText} step="01" title="Branding & Period"
            desc="Logo, month, pay date & attendance"
            open={openSections.has('branding')} onToggle={() => toggleSection('branding')}>

            <div className={tabStyles.logoSplit}>
              <div className={tabStyles.logoBrick}>
                <span className={tabStyles.fldLabel}>Company Logo</span>
                <input type="file" id="logoUpload" accept="image/*"
                  style={{ display: 'none' }}
                  onClick={e => { e.target.value = ''; }}
                  onChange={handleLogo}
                />
                <label htmlFor="logoUpload" className={tabStyles.uploadBox}>
                  {draft.logo
                    ? <img src={draft.logo} alt="Logo" className={tabStyles.imgPreview} />
                    : <>
                        <span className="material-icons" style={{ color: 'var(--color-ink-muted)', fontSize: 26 }}>file_upload</span>
                        <span className={tabStyles.uploadLabel}>Upload Logo</span>
                      </>
                  }
                </label>
                <div className={tabStyles.uploadHint}>
                  <p>Landscape · max 1 MB</p>
                  <p>Default: OryFolks logo</p>
                </div>
                {draft.logo && (
                  <button className={tabStyles.removeImg} onClick={() => upLogo(null)}>Remove</button>
                )}
              </div>

              <div className={tabStyles.settingsBrick}>
                <div className={tabStyles.formSubHead}>Pay Period</div>
                <div className={tabStyles.formGrid3}>
                  <div className={tabStyles.formField}>
                    <span className={tabStyles.fldLabel}>Month</span>
                    <select className={tabStyles.fldInput} value={draft.monthIdx}
                      onChange={e => handleMonthYear(parseInt(e.target.value), draft.year)}>
                      {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
                    </select>
                  </div>
                  <div className={tabStyles.formField}>
                    <span className={tabStyles.fldLabel}>Year</span>
                    <select className={tabStyles.fldInput} value={draft.year}
                      onChange={e => handleMonthYear(draft.monthIdx, parseInt(e.target.value))}>
                      {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </div>
                  <div className={tabStyles.formField}>
                    <span className={tabStyles.fldLabel}>
                      Pay Date <span className={tabStyles.autoTag}>auto</span>
                    </span>
                    <input className={tabStyles.fldInput} value={draft.emp.payDate}
                      placeholder="30-Apr-2026"
                      onChange={e => upEmp(p => ({ ...p, payDate: e.target.value }))} />
                  </div>
                </div>

                <div className={tabStyles.formDivider} style={{ margin: '6px 0' }} />
                <div className={tabStyles.formSubHead}>Attendance</div>
                <div className={tabStyles.formGrid2}>
                  <div className={tabStyles.formField}>
                    <span className={tabStyles.fldLabel}>
                      Paid Days <span className={tabStyles.autoTag}>auto</span>
                    </span>
                    <input className={tabStyles.fldInput} type="number" readOnly aria-label="Paid Days"
                      title={`Cycle days (${cycleDays}, weekends and holidays included) minus LOP days`}
                      value={paidDaysOf(cycleDays, draft.emp.lopDays)} />
                  </div>
                  <div className={tabStyles.formField}>
                    <span className={tabStyles.fldLabel}>
                      LOP Days
                      <span className={tabStyles.autoTag} style={{ background: '#fef3c7', color: 'var(--color-warning-text)' }}>
                        auto-LOP
                      </span>
                    </span>
                    <input className={tabStyles.fldInput} type="number" min="0" max="31"
                      value={draft.emp.lopDays}
                      onChange={e => handleLopDaysChange(e.target.value)} />
                  </div>
                </div>

                <div className={tabStyles.infoNote} style={{ marginTop: 8, marginBottom: 0 }}>
                  <span className="material-icons" style={{ fontSize: 15 }}>info</span>
                  Paid Days = all {cycleDays} days of this pay cycle (weekends and holidays included) minus LOP Days, so Paid Days + LOP Days = {cycleDays}.
                  A joiner counts only the days from the joining date.
                </div>
                <div className={tabStyles.infoNote} style={{ marginTop: 8, marginBottom: 0 }}>
                  <span className="material-icons" style={{ fontSize: 15 }}>info</span>
                  Company name &amp; contact are pulled from <strong>General Settings</strong>.
                </div>
              </div>
            </div>
          </Section>

          {/* 02 Employee Details */}
          <Section icon={User} step="02" title="Employee Details"
            desc="Personal and employment information"
            open={openSections.has('employee')} onToggle={() => toggleSection('employee')}>

            <div className={tabStyles.formSection}>
              <div className={tabStyles.formSubHead}>Personal Information</div>
              <div className={tabStyles.formGrid2}>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>Employee Name</span>
                  <input className={tabStyles.fldInput} value={draft.emp.name}
                    onChange={e => upEmp(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>Employee ID</span>
                  <input className={tabStyles.fldInput} value={draft.emp.empId}
                    onChange={e => upEmp(p => ({ ...p, empId: e.target.value }))} />
                </div>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>Date of Joining</span>
                  <input className={tabStyles.fldInput} type="date" value={draft.emp.joiningDate}
                    onChange={e => upEmp(p => ({ ...p, joiningDate: e.target.value }))} />
                </div>
              </div>

              <div className={tabStyles.formDivider} />
              <div className={tabStyles.formSubHead}>Position</div>
              <div className={tabStyles.formGrid2}>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>Designation</span>
                  <input className={tabStyles.fldInput} value={draft.emp.designation}
                    onChange={e => upEmp(p => ({ ...p, designation: e.target.value }))} />
                </div>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>Department</span>
                  <select className={tabStyles.fldInput} value={draft.emp.department}
                    onChange={e => upEmp(p => ({ ...p, department: e.target.value }))}>
                    {DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}
                    {!DEPARTMENTS.includes(draft.emp.department) && (
                      <option value={draft.emp.department}>{draft.emp.department}</option>
                    )}
                  </select>
                </div>
              </div>
            </div>
          </Section>

          {/* 03 Statutory & Compliance */}
          <Section icon={Shield} step="03" title="Statutory & Compliance"
            desc="Tax regime, PAN, PF, UAN and banking"
            open={openSections.has('statutory')} onToggle={() => toggleSection('statutory')}>

            <div className={tabStyles.formSection}>
              <div className={tabStyles.formSubHead}>Tax Compliance</div>
              <div className={tabStyles.formGrid2}>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>
                    PAN Number
                    <span className={tabStyles.fmtTag}>AAAAA9999A</span>
                    {draft.emp.panNumber && (
                      panOk
                        ? <span className={tabStyles.validChip}><Check size={9} /> Valid</span>
                        : <span className={tabStyles.invalidChip}><AlertCircle size={9} /> Invalid</span>
                    )}
                  </span>
                  <input
                    className={`${tabStyles.fldInput}${draft.emp.panNumber && !panOk ? ' ' + tabStyles.fldInputErr : ''}`}
                    value={draft.emp.panNumber} maxLength={10} placeholder="ABCDE1234F"
                    onChange={e => upEmp(p => ({ ...p, panNumber: e.target.value.toUpperCase() }))}
                  />
                </div>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>
                    Tax Regime
                    <span className={tabStyles.autoTag} style={{ background: '#fef3c7', color: 'var(--color-warning-text)' }}>auto-TDS</span>
                  </span>
                  <div className={tabStyles.regimePill}>
                    <button type="button"
                      className={`${tabStyles.regimePillBtn} ${draft.emp.taxRegime !== 'OLD_REGIME' ? tabStyles.regimePillActive : ''}`}
                      onClick={() => handleRegimeChange('NEW_REGIME')}>
                      New Regime
                    </button>
                    <button type="button"
                      className={`${tabStyles.regimePillBtn} ${draft.emp.taxRegime === 'OLD_REGIME' ? tabStyles.regimePillActive : ''}`}
                      onClick={() => handleRegimeChange('OLD_REGIME')}>
                      Old Regime
                    </button>
                  </div>
                </div>
              </div>

              <div className={tabStyles.formDivider} />
              <div className={tabStyles.formSubHead}>Provident Fund</div>
              <div className={tabStyles.formGrid2}>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>
                    UAN Number
                    <span className={tabStyles.fmtTag}>12 digits</span>
                    {draft.emp.uanNumber && (
                      uanOk
                        ? <span className={tabStyles.validChip}><Check size={9} /> Valid</span>
                        : <span className={tabStyles.invalidChip}><AlertCircle size={9} /> Must be 12 digits</span>
                    )}
                  </span>
                  <input
                    className={`${tabStyles.fldInput}${draft.emp.uanNumber && !uanOk ? ' ' + tabStyles.fldInputErr : ''}`}
                    value={draft.emp.uanNumber} placeholder="123456789012"
                    onChange={e => upEmp(p => ({ ...p, uanNumber: e.target.value }))}
                  />
                </div>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>PF Number</span>
                  <input className={tabStyles.fldInput} value={draft.emp.pfNumber}
                    placeholder="PF/BLR/12345/67890"
                    onChange={e => upEmp(p => ({ ...p, pfNumber: e.target.value }))} />
                </div>
              </div>

              <div className={tabStyles.formDivider} />
              <div className={tabStyles.formSubHead}>Banking</div>
              <div className={tabStyles.formGrid2}>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>Bank Name</span>
                  <select className={tabStyles.fldInput} value={draft.emp.bankName}
                    onChange={e => upEmp(p => ({ ...p, bankName: e.target.value }))}>
                    {BANKS.map(b => <option key={b} value={b}>{b}</option>)}
                    {!BANKS.includes(draft.emp.bankName) && (
                      <option value={draft.emp.bankName}>{draft.emp.bankName}</option>
                    )}
                  </select>
                </div>
                <div className={tabStyles.formField}>
                  <span className={tabStyles.fldLabel}>Account Number</span>
                  <input className={tabStyles.fldInput} value={draft.emp.accountNo}
                    placeholder="XXXX XXXX 1234"
                    onChange={e => upEmp(p => ({ ...p, accountNo: e.target.value }))} />
                </div>
              </div>

              <div className={tabStyles.infoNote}>
                <span className="material-icons" style={{ fontSize: 15 }}>shield</span>
                PAN, PF and UAN are <strong>masked</strong> on the printed payslip for data privacy.
              </div>
            </div>
          </Section>

          {/* 04 Income Details */}
          <Section icon={Wallet} step="04"
            title="Income Details"
            desc={`Gross ₹${grossPay.toLocaleString('en-IN', { maximumFractionDigits: 0 })} · Net ₹${netPay.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`}
            open={openSections.has('income')} onToggle={() => toggleSection('income')}>

            {/* TDS strip */}
            <div className={tabStyles.tdsInfoStrip}>
              <div className={tabStyles.tdsStripLeft}>
                <span className={tabStyles.tdsStripLabel}>TDS/mo</span>
                <strong>₹{calcTDS(grossPay, draft.emp.taxRegime || 'NEW_REGIME').toLocaleString('en-IN')}</strong>
                <span className={tabStyles.tdsStripRegime}>
                  {draft.emp.taxRegime === 'OLD_REGIME' ? 'Old Regime' : 'New Regime'}
                </span>
              </div>
              <button type="button" className={tabStyles.tdsRecalcBtn}
                title="Force-recalculate TDS from current gross"
                onClick={() => {
                  const regime = draft.emp.taxRegime || 'NEW_REGIME';
                  const tds    = calcTDS(grossPay, regime);
                  upDraft(d => ({
                    ...d,
                    deds: d.deds.map(x => x.label === 'Income Tax (TDS)' ? { ...x, amount: String(tds) } : x),
                  }));
                  toast.success(`TDS updated to ₹${tds.toLocaleString('en-IN')}`);
                }}>
                <RefreshCw size={12} /> Recalculate
              </button>
            </div>

            <datalist id="earnSuggestions">
              {EARN_SUGGESTIONS.map(sg => <option key={sg} value={sg} />)}
            </datalist>
            <datalist id="dedSuggestions">
              {DED_SUGGESTIONS.map(sg => <option key={sg} value={sg} />)}
            </datalist>

            <div className={tabStyles.incomeGrid}>
              {/* Earnings */}
              <div className={tabStyles.incomeCol}>
                <div className={tabStyles.colHead}>
                  <span className="material-icons" style={{ fontSize: 14, color: 'var(--color-success)' }}>trending_up</span>
                  Earnings
                  <span className={tabStyles.colTotal}>
                    ₹{grossPay.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </span>
                </div>
                {draft.earnings.map(item => {
                  const pct     = grossPay > 0 ? Math.round((parseFloat(item.amount) || 0) / grossPay * 100) : 0;
                  const isBasic = item.label === 'Basic Salary';
                  return (
                    <div key={item.id} className={tabStyles.itemRowEarn}>
                      <input className={tabStyles.labelInput} value={item.label}
                        placeholder="Earning name" list="earnSuggestions"
                        onChange={e => handleEarnLblChange(item.id, e.target.value)} />
                      <span className={pct > 0 ? tabStyles.pctBadge : tabStyles.pctBadgeEmpty}>
                        {pct > 0 ? `${pct}%` : ''}
                      </span>
                      <div className={`${tabStyles.inputGroup} ${isBasic ? tabStyles.inputGroupBasic : ''}`}>
                        <span className={tabStyles.inputPfx}>₹</span>
                        <input className={tabStyles.inputPfxInput} value={item.amount}
                          placeholder="0"
                          title={isBasic ? 'PF auto-updates (12%, max ₹1,800)' : undefined}
                          onChange={e => handleEarnAmtChange(item.id, e.target.value)} />
                      </div>
                      <button className={tabStyles.rmBtn} onClick={() => removeEarning(item.id)} title="Remove">
                        <span className="material-icons">close</span>
                      </button>
                    </div>
                  );
                })}
                <button className={tabStyles.addBtn} onClick={addEarning}>
                  <span className="material-icons">add</span> Add Earning
                </button>
              </div>

              <div className={tabStyles.colDivider} />

              {/* Deductions */}
              <div className={tabStyles.incomeCol}>
                <div className={tabStyles.colHead}>
                  <span className="material-icons" style={{ fontSize: 14, color: 'var(--color-danger)' }}>trending_down</span>
                  Deductions
                  <span className={tabStyles.colTotal} style={{ color: 'var(--color-danger)' }}>
                    ₹{totDeds.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
                  </span>
                </div>
                {draft.deds.map(item => (
                  <div key={item.id} className={tabStyles.itemRow}>
                    <input className={tabStyles.labelInput} value={item.label}
                      placeholder="Deduction name" list="dedSuggestions"
                      onChange={e => handleDedChange(item.id, 'label', e.target.value)} />
                    <div className={tabStyles.inputGroup}>
                      <span className={tabStyles.inputPfx}>₹</span>
                      <input className={tabStyles.inputPfxInput} value={item.amount}
                        placeholder="0"
                        onChange={e => handleDedChange(item.id, 'amount', e.target.value)} />
                    </div>
                    <button className={tabStyles.rmBtn} onClick={() => removeDeduct(item.id)} title="Remove">
                      <span className="material-icons">close</span>
                    </button>
                  </div>
                ))}
                <button className={tabStyles.addBtn} onClick={addDeduction}>
                  <span className="material-icons">add</span> Add Deduction
                </button>
              </div>
            </div>

            {/* Summary bar */}
            <div className={tabStyles.summaryBar}>
              <div className={tabStyles.summaryItem}>
                <span className={tabStyles.summaryLabel}>Gross</span>
                <span className={tabStyles.summaryVal} style={{ color: 'var(--color-success)' }}>
                  ₹{grossPay.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <span className={tabStyles.summaryMinus}>−</span>
              <div className={tabStyles.summaryItem}>
                <span className={tabStyles.summaryLabel}>Deductions</span>
                <span className={tabStyles.summaryVal} style={{ color: 'var(--color-danger)' }}>
                  ₹{totDeds.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <span className={tabStyles.summaryEquals}>=</span>
              <div className={tabStyles.summaryItem}>
                <span className={tabStyles.summaryLabel}>Net Pay</span>
                <span className={tabStyles.summaryVal} style={{ color: '#1d4ed8', fontWeight: 800, fontSize: 17 }}>
                  ₹{netPay.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </Section>

          {/* 05 Field Visibility */}
          <Section icon={Eye} step="05" title="Field Visibility"
            desc="Toggle which info fields appear on the payslip"
            open={openSections.has('visibility')} onToggle={() => toggleSection('visibility')}>

            <div className={tabStyles.formSection}>
              <div className={tabStyles.formSubHead}>Employee Information</div>
              <div className={tabStyles.toggleGrid}>
                {Object.entries(draft.fieldConfig.empInfo).map(([key, { label, visible }]) => (
                  <div key={key} className={tabStyles.toggleRow}>
                    <span className={tabStyles.toggleLabel}>{label}</span>
                    <button type="button"
                      className={`${tabStyles.toggleSwitch} ${visible ? tabStyles.toggleOn : ''}`}
                      onClick={() => toggleField('empInfo', key)}
                      aria-pressed={visible}>
                      <span className={tabStyles.toggleThumb} />
                    </button>
                  </div>
                ))}
              </div>
              <div className={tabStyles.formDivider} />
              <div className={tabStyles.formSubHead}>Payment Information</div>
              <div className={tabStyles.toggleGrid}>
                {Object.entries(draft.fieldConfig.payInfo).map(([key, { label, visible }]) => (
                  <div key={key} className={tabStyles.toggleRow}>
                    <span className={tabStyles.toggleLabel}>{label}</span>
                    <button type="button"
                      className={`${tabStyles.toggleSwitch} ${visible ? tabStyles.toggleOn : ''}`}
                      onClick={() => toggleField('payInfo', key)}
                      aria-pressed={visible}>
                      <span className={tabStyles.toggleThumb} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </Section>

        </div>
        )}

        {/* ── Review page: full payslip preview ─────────────────────────── */}
        {view === 'review' && (
        <div className={tabStyles.previewPanel}>
          <div className={tabStyles.previewCard}>
            <div className={tabStyles.previewHeader}>
              <span className={tabStyles.liveDot} />
              Payslip Review
              <span className={tabStyles.previewNote}>final layout · how it prints</span>
            </div>
            <div className={tabStyles.previewBody}>
              <ScaledPreview data={templateData} company={templateCompany} />
            </div>
          </div>
        </div>
        )}

      </div>

      {showDiscard && <DiscardModal onKeep={() => setShowDiscard(false)} onDiscard={confirmDiscard} />}
    </div>
  );
}