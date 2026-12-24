import { useEffect, useState } from 'react';
import { Grid3x3 } from 'lucide-react';
import api from '../../services/api';
import { C } from '../../components/ui-kit';
import AttendanceDaysCard from '../user/AttendanceDaysCard';

// Cell look per day code (P, A, HL, HP, LOP, WO, PH). Anything unrecorded stays an empty cell.
const CELL = {
  P:   { text: 'P',   bg: '#dcfce7', fg: '#166534' },
  A:   { text: 'A',   bg: '#dbeafe', fg: '#1e40af' },
  HL:  { text: 'HL',  bg: '#fef3c7', fg: '#92400e' },
  HP:  { text: 'HP',  bg: '#e0f2fe', fg: '#075985' },
  LOP: { text: 'LOP', bg: '#fee2e2', fg: '#991b1b' },
  WO:  { text: 'WO',  bg: '#f1f5f9', fg: '#64748b' },
  PH:  { text: 'PH',  bg: '#ede9fe', fg: '#5b21b6' },
};

const EXCEPTION_LABEL = {
  LOP: 'Loss of pay',
  HALF_DAY_LOP: 'Half day (other half LOP)',
  HALF_DAY_PAID: 'Half day (other half paid)',
  PAID_LEAVE: 'Paid leave',
};

const WARNING_LABEL = {
  TOTALS_MISMATCH: 'Totals do not match the days',
  LOP_ON_NON_WORKING_DAY: 'LOP on a weekend / holiday',
  DATES_NOT_RECORDED: 'No dates recorded',
};

// A date-only value (no time zone): built from its parts so it can never slip a day.
const fmtDate = (iso) => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', weekday: 'short' });
};

const num = (v) => (Math.abs(v - Math.round(v)) < 0.01 ? String(Math.round(v)) : String(v));

/**
 * HR's whole-company views for one pay month: the register (employees x cycle days) and the exceptions list.
 * Both come from /hr/attendance-register, built from each employee's own staff calendar, so a cell is never a guess.
 * The parent keys this by month + year, so a new period remounts it (fresh load, nothing left open).
 * Picking an employee opens that employee's full calendar underneath.
 */
export default function AttendanceRegisterPanel({ month, year }) {
  const [view, setView] = useState('register'); // register | exceptions
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading'); // loading | ok | error
  const [open, setOpen] = useState(null);        // employeeId whose calendar is open

  useEffect(() => {
    let alive = true;
    api.get('/hr/attendance-register', { params: { month, year } })
      .then(({ data: d }) => {
        if (!alive) return;
        // Anything that is not a register (no columns/rows) is treated as a failed load rather than rendered half-empty.
        if (!d || !Array.isArray(d.columns) || !Array.isArray(d.rows)) { setState('error'); return; }
        setData(d); setState('ok');
      })
      .catch(() => { if (alive) setState('error'); });
    return () => { alive = false; };
  }, [month, year]);

  const exceptions = data?.exceptions || [];
  const warnings = data?.warnings || [];
  const attention = warnings.length;
  const openRow = open ? (data?.rows || []).find((r) => r.employeeId === open) : null;

  const tab = (id, label) => (
    <button type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
      style={{ border: 'none', cursor: 'pointer', padding: '6px 14px', borderRadius: 99, fontWeight: 700, fontSize: '0.8rem',
        background: view === id ? C.blue : 'transparent', color: view === id ? '#fff' : C.muted }}>
      {label}
    </button>
  );

  return (
    <div data-testid="attendance-register" style={{ marginTop: 18, background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Grid3x3 size={15} color={C.blue} />
        <span style={{ fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: C.text }}>
          Register &amp; exceptions
        </span>
        <div role="tablist" style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
          {tab('register', 'Register')}
          {tab('exceptions', `Exceptions${state === 'ok' ? ` (${exceptions.length + attention})` : ''}`)}
        </div>
      </div>

      {state === 'loading' && <div style={{ padding: 20, color: C.muted }}>Loading register…</div>}
      {state === 'error' && <div role="alert" style={{ padding: 20, color: C.text }}>Could not load the register. Please try again.</div>}

      {state === 'ok' && view === 'register' && (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: '0.75rem', width: '100%' }}>
              <thead>
                <tr>
                  <th style={{ ...th, position: 'sticky', left: 0, background: C.bg, textAlign: 'left' }}>Employee</th>
                  {data.columns.map((c) => (
                    <th key={c.date} style={{ ...th, background: c.weekend || c.holiday ? '#f1f5f9' : C.bg }} title={c.holiday || undefined}>
                      {Number(c.date.slice(8))}
                    </th>
                  ))}
                  <th style={th}>P</th><th style={th}>Leave</th><th style={th}>LOP</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.employeeId} style={{ borderTop: `1px solid ${C.border}`, background: open === r.employeeId ? C.blueL : undefined }}>
                    <td style={{ ...td, position: 'sticky', left: 0, background: C.white, textAlign: 'left', whiteSpace: 'nowrap' }}>
                      <button type="button" onClick={() => setOpen(open === r.employeeId ? null : r.employeeId)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: C.blue, fontWeight: 700, padding: 0, textAlign: 'left' }}>
                        {r.name || r.employeeId}
                      </button>
                      <div style={{ color: C.muted, fontSize: '0.68rem' }}>
                        {r.employeeId}{r.basis === 'DERIVED' ? ' · from totals' : ''}{r.basis === 'NOT_RECORDED' || r.basis === 'TOTALS_ONLY' ? ' · dates not recorded' : ''}
                      </div>
                    </td>
                    {r.codes.map((code, i) => {
                      const s = code ? CELL[code] : null;
                      return (
                        <td key={data.columns[i].date} style={{ ...td, padding: 2 }} title={code ? `${data.columns[i].date}: ${code}` : undefined}>
                          {s ? <span style={{ display: 'block', minWidth: 22, padding: '3px 0', borderRadius: 4, background: s.bg, color: s.fg, fontWeight: 700 }}>{s.text}</span> : ''}
                        </td>
                      );
                    })}
                    {r.basis === 'NOT_RECORDED'
                      ? <td style={td} colSpan={3}>—</td>
                      : (<><td style={td}>{num(r.present)}</td><td style={td}>{num(r.paidLeave)}</td><td style={{ ...td, color: r.lop > 0 ? '#991b1b' : undefined, fontWeight: r.lop > 0 ? 700 : 400 }}>{num(r.lop)}</td></>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {data.rows.length === 0 && <div style={{ padding: 20, color: C.muted }}>No employees on the roster for this pay month.</div>}
          </div>
          <div style={{ padding: '10px 20px', color: C.muted, fontSize: '0.74rem', borderTop: `1px solid ${C.border}` }}>
            P present · A paid leave · HL / HP half day · LOP loss of pay · WO week off · PH holiday. Blank = nothing recorded; no date is guessed. Click a name to open the full calendar.
          </div>
        </>
      )}

      {state === 'ok' && view === 'exceptions' && (
        <div style={{ padding: '4px 0 8px' }}>
          {warnings.length > 0 && (
            <div data-testid="attendance-warnings" style={{ padding: '10px 20px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.78rem', color: C.amberDeep, marginBottom: 6 }}>Needs a second look</div>
              {warnings.map((w, i) => (
                <div key={`${w.employeeId}-${w.type}-${i}`} style={{ padding: '6px 0', borderTop: i ? `1px solid ${C.border}` : 'none', fontSize: '0.82rem', color: C.text }}>
                  <button type="button" onClick={() => { setView('register'); setOpen(w.employeeId); }}
                    style={{ border: 'none', background: 'none', cursor: 'pointer', color: C.blue, fontWeight: 700, padding: 0 }}>
                    {w.name || w.employeeId}
                  </button>
                  {' — '}<strong>{WARNING_LABEL[w.type] || w.type}.</strong> <span style={{ color: C.muted }}>{w.detail}</span>
                </div>
              ))}
            </div>
          )}
          <div style={{ padding: '10px 20px' }}>
            <div style={{ fontWeight: 700, fontSize: '0.78rem', color: C.text, marginBottom: 6 }}>Leave, loss of pay and half days</div>
            {exceptions.length === 0
              ? <div style={{ color: C.muted, fontSize: '0.84rem' }}>None recorded with a date for this pay month.</div>
              : (
                <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.82rem' }}>
                  <thead><tr><th style={{ ...th, textAlign: 'left' }}>Date</th><th style={{ ...th, textAlign: 'left' }}>Employee</th><th style={{ ...th, textAlign: 'left' }}>Type</th></tr></thead>
                  <tbody>
                    {exceptions.map((x, i) => (
                      <tr key={`${x.employeeId}-${x.date}-${i}`} style={{ borderTop: `1px solid ${C.border}` }}>
                        <td style={{ ...td, textAlign: 'left' }}>{fmtDate(x.date)}</td>
                        <td style={{ ...td, textAlign: 'left' }}>
                          <button type="button" onClick={() => { setView('register'); setOpen(x.employeeId); }}
                            style={{ border: 'none', background: 'none', cursor: 'pointer', color: C.blue, fontWeight: 700, padding: 0 }}>
                            {x.name || x.employeeId}
                          </button>
                        </td>
                        <td style={{ ...td, textAlign: 'left' }}>{EXCEPTION_LABEL[x.type] || x.type}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
          </div>
        </div>
      )}

      {openRow && view === 'register' && (
        <div style={{ padding: '14px 20px', borderTop: `1px solid ${C.border}` }}>
          <AttendanceDaysCard
            endpoint={`/hr/employees/${encodeURIComponent(openRow.employeeId)}/attendance-days`}
            month={month}
            year={year}
            audience="staff"
          />
        </div>
      )}
    </div>
  );
}

const th = { padding: '8px 6px', fontSize: '0.68rem', fontWeight: 700, color: C.faint, textAlign: 'center', whiteSpace: 'nowrap' };
const td = { padding: '6px', textAlign: 'center', color: C.textMid };
