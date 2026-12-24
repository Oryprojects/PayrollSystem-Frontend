// Demo data + option lists for the payslip template designer.
// The sample figures model the DECIDED payroll rules (docs/REDESIGN.md):
// fixed salary split 40/20/11.25/6.25/22.5 (no DA), PF = min(12% × Basic,
// ₹1,800), ESI ₹0 by policy, LOP = gross ÷ the cycle's calendar days × LOP days.
import { calcTDS, getLastDayLabel, sumAmounts } from './utils';

export const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
];

export const NOW      = new Date();
export const CUR_YEAR = NOW.getFullYear();
export const YEARS    = [CUR_YEAR - 1, CUR_YEAR, CUR_YEAR + 1];

export const BANKS = [
  'HDFC Bank','ICICI Bank','State Bank of India (SBI)','Axis Bank',
  'Kotak Mahindra Bank','Yes Bank','Punjab National Bank (PNB)',
  'Bank of Baroda','Canara Bank','IndusInd Bank',
  'Union Bank of India','Federal Bank','Other',
];

export const DEPARTMENTS = [
  'Engineering','Product','Design','Marketing','Sales',
  'Human Resources','Finance','Operations','Legal',
  'Customer Success','Data & Analytics','Other',
];

export const EARN_SUGGESTIONS = [
  'Basic Salary','House Rent Allowance (HRA)',
  'Conveyance Allowance','Medical Allowance','Special Allowance',
  'Performance Bonus','Arrears','Bonus',
  'City Compensatory Allowance','Travel Allowance','Shift Allowance',
];

export const DED_SUGGESTIONS = [
  'Provident Fund (PF)','Professional Tax','Income Tax (TDS)',
  'Employee State Insurance (ESI)','Health Insurance',
  'Loss of Pay (LOP)',
  'Gratuity','NPS Contribution',
];

export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const UAN_RE = /^\d{12}$/;

// Sample gross ₹86,000 on the fixed split (Special Allowance balances to 100%)
export const INIT_EARNINGS = [
  { id: 1, label: 'Basic Salary',               amount: '34400' }, // 40%
  { id: 2, label: 'House Rent Allowance (HRA)', amount: '17200' }, // 20%
  { id: 3, label: 'Conveyance Allowance',       amount: '9675'  }, // 11.25%
  { id: 4, label: 'Medical Allowance',          amount: '5375'  }, // 6.25%
  { id: 5, label: 'Special Allowance',          amount: '19350' }, // 22.5%
  { id: 6, label: 'Performance Allowances',     amount: ''      },
  { id: 7, label: 'Arrears',                    amount: ''      },
  { id: 8, label: 'Bonus',                      amount: ''      },
];

const _INIT_GROSS = sumAmounts(INIT_EARNINGS);

export const INIT_DEDUCTIONS = [
  { id: 1, label: 'Provident Fund (PF)',            amount: '1800' }, // min(12% × Basic, ₹1,800)
  { id: 2, label: 'Professional Tax',               amount: '200'  }, // AP top slab
  { id: 3, label: 'Income Tax (TDS)',               amount: String(calcTDS(_INIT_GROSS, 'NEW_REGIME')) },
  { id: 4, label: 'Employee State Insurance (ESI)', amount: ''     }, // ₹0 by company policy
  { id: 5, label: 'Health Insurance',               amount: ''     },
  { id: 6, label: 'Loss of Pay (LOP)',              amount: '5733.33' }, // 86,000 ÷ 30 × 2
];

export const INIT_FIELD_CONFIG = {
  // Employee Information = who the employee is, incl. statutory identifiers.
  empInfo: {
    name:        { label: 'Employee Name',   visible: true },
    empId:       { label: 'Employee ID',     visible: true },
    designation: { label: 'Designation',     visible: true },
    department:  { label: 'Department',      visible: true },
    joiningDate: { label: 'Date of Joining', visible: true },
    panNumber:   { label: 'PAN Number',      visible: true },
    uanNumber:   { label: 'UAN Number',      visible: true },
    pfNumber:    { label: 'PF Number',       visible: true },
  },
  // Payment Information = pay period, attendance basis, tax regime, and where
  // the money is sent (bank). Statutory IDs live in Employee Information.
  payInfo: {
    payPeriod:   { label: 'Pay Period',    visible: true },
    payDate:     { label: 'Pay Date',      visible: true },
    workingDays: { label: 'Paid Days',     visible: true },
    lopDays:     { label: 'LOP Days',      visible: true },
    taxRegime:   { label: 'Tax Regime',    visible: true },
    bankName:    { label: 'Bank Name',     visible: true },
    accountNo:   { label: 'Account No',    visible: true },
  },
};

export const INIT_EMP = {
  name:        'Rajesh Kumar',
  empId:       'EMP-2024-001',
  designation: 'Senior Software Engineer',
  department:  'Engineering',
  joiningDate: '2020-01-15',
  panNumber:   'ABCDE1234F',
  pfNumber:    'PF/BLR/12345/67890',
  uanNumber:   '123456789012',
  bankName:    'HDFC Bank',
  accountNo:   'XXXX XXXX 1234',
  lopDays:     '2',
  taxRegime:   'NEW_REGIME',
};

export function makeSnap(monthIdx, year, emp, earnings, deds, logo, fieldConfig) {
  return {
    monthIdx, year, logo,
    fieldConfig: fieldConfig || INIT_FIELD_CONFIG,
    emp: {
      ...emp,
      payPeriod:   `${MONTHS[monthIdx]} ${year}`,
      payDate:     emp.payDate     || getLastDayLabel(monthIdx, year),
    },
    earnings,
    deds,
  };
}

export const INIT_M    = NOW.getMonth();
export const INIT_SNAP = makeSnap(INIT_M, CUR_YEAR, {
  ...INIT_EMP,
  payDate:     getLastDayLabel(INIT_M, CUR_YEAR),
}, INIT_EARNINGS, INIT_DEDUCTIONS, null, INIT_FIELD_CONFIG);
