import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../../services/api';
import { C } from '../../components/ui-kit/tokens';
import { formatINR } from '../../utils/formatINR';
import { canonMonth } from '../../utils/monthName';
import { SalaryRevisedNote } from '../../components/common/SalaryRevisedBadge';

// Whole rupees: "₹0" not "₹0.00"; any decimals are rounded off (Intl rounds half away from zero).
const fmt = (v) => formatINR(v);

const EARNINGS = [
  ['Basic', 'basicSalary'],
  ['HRA', 'hra'],
  ['Conveyance', 'convenienceAllowance'],
  ['Medical', 'medicalAllowance'],
  ['Special', 'specialAllowance'],
  ['DA', 'da', true],
  ['Performance', 'performanceAllowance', true],
  ['Arrears', 'arrears', true],
  ['Bonus', 'bonus', true],
  ['Other', 'otherAllowances', true],
];
const DEDUCTIONS = [
  ['PF', 'pf'],
  ['PT', 'professionalTax'],
  ['ESI', 'esi'],
  ['TDS', 'tds'],
  ['LOP', 'lop'],
];

function Row({ label, value, bold }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${C.border}`, fontWeight: bold ? 800 : 500, color: C.text, fontSize: '0.88rem' }}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

// Payslip detail for one period, opened from the dashboard's Recent Payslips (BUG-001).
// /employee/payslips/:year/:month  (month = 1..12)
export default function UserPayslipDetail() {
  const { year, month } = useParams();
  const navigate = useNavigate();
  const [slip, setSlip] = useState(null);
  const [state, setState] = useState('loading'); // loading | ok | missing | error

  useEffect(() => {
    let alive = true;
    api.get(`/employee/payslips/${year}/${month}`)
      .then(({ data }) => { if (alive) { setSlip(data); setState('ok'); } })
      .catch((err) => { if (alive) setState(err.response?.status === 404 ? 'missing' : 'error'); });
    return () => { alive = false; };
  }, [year, month]);

  const monthName = slip ? (canonMonth(slip.month) || slip.month) : null;

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <button onClick={() => navigate('/employee')}
          style={{ display: 'flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', cursor: 'pointer', color: C.muted, fontWeight: 600, marginBottom: 16 }}>
          <ArrowLeft size={15} /> Back to Dashboard
        </button>

        {state === 'loading' && <div style={{ color: C.muted }}>Loading payslip…</div>}
        {state === 'missing' && <div role="alert" style={{ color: C.text }}>No payslip is available for this period.</div>}
        {state === 'error' && <div role="alert" style={{ color: C.text }}>Could not load the payslip. Please try again.</div>}

        {state === 'ok' && slip && (
          <div style={{ background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, padding: '24px 28px' }}>
            <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: C.text }}>
              Payslip — {monthName} {slip.year}
            </h1>
            <div style={{ color: C.muted, fontSize: '0.82rem', margin: '4px 0 18px' }}>
              {slip.employeeName} · {slip.employeeId} · {slip.status}
            </div>
            <SalaryRevisedNote revised={slip.salaryRevised} />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 28 }}>
              <div>
                <div style={{ fontWeight: 700, color: C.muted, fontSize: '0.75rem', textTransform: 'uppercase', marginBottom: 6 }}>Earnings</div>
                {EARNINGS.filter(([, k, optional]) => !optional || (Number(slip[k]) || 0) !== 0)   // a recovery shows as a line below zero
                  .map(([label, k]) => <Row key={k} label={label} value={fmt(slip[k] ?? 0)} />)}
                <Row label="Gross" value={fmt(slip.grossSalary)} bold />
              </div>
              <div>
                <div style={{ fontWeight: 700, color: C.muted, fontSize: '0.75rem', textTransform: 'uppercase', marginBottom: 6 }}>Deductions</div>
                {DEDUCTIONS.map(([label, k]) => <Row key={k} label={label} value={fmt(slip[k] ?? 0)} />)}
                <Row label="Total Deductions" value={fmt(slip.totalDeductions)} bold />
              </div>
            </div>

            <div style={{ marginTop: 20 }}>
              <Row label="LOP Days" value={slip.lopDays ?? 0} />
              <Row label="PAN" value={slip.maskedPan || '—'} />
              <Row label="UAN" value={slip.maskedUan || '—'} />
              <Row label="Net Pay" value={fmt(slip.netSalary)} bold />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
