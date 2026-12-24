import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import api from '../../services/api';
import AbsentNote from '../../components/AbsentNote';

// The day-by-day view of one pay month (BUG-008): which days were present, paid leave or loss of pay, and which were
// weekends or holidays - so the employee can check for themselves that none of those cost them pay. It shows only what
// the server kept from the attendance that was loaded; a month recorded as totals only says so instead of guessing.

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Read from the ISO text, never through Date, so the viewer's time zone cannot move a day.
const parts = (iso) => String(iso).split('-').map(Number);
const dayNum = (iso) => parts(iso)[2];
const monthAbbr = (iso) => MONTH_ABBR[parts(iso)[1] - 1];
const longDay = (d) => `${WEEKDAYS[d.dayOfWeek - 1]} ${dayNum(d.date)} ${monthAbbr(d.date)}`;
const fmtRange = (s, e) => `${dayNum(s)} ${monthAbbr(s)} – ${dayNum(e)} ${monthAbbr(e)} ${parts(e)[0]}`;
const fmtDays = (n) => String(Number(n));

// code -> chip colours. LOP is the loudest on purpose: it is the one that costs money.
const CODE_STYLE = {
  P:   { bg: 'var(--color-success-light)', fg: 'var(--color-success)' },
  A:   { bg: '#e0e7ff', fg: 'var(--color-primary-hover)' },
  HP:  { bg: '#e0e7ff', fg: 'var(--color-primary-hover)' },
  HL:  { bg: '#ffedd5', fg: '#c2410c' },
  LOP: { bg: '#ea580c', fg: '#ffffff' },
  WO:  { bg: '#e2e8f0', fg: '#475569' },
  PH:  { bg: '#dbeafe', fg: '#1d4ed8' },
};
const LEGEND = [
  ['P', 'Present'], ['A', 'Absent'], ['HL', 'Half day (other half LOP)'], ['HP', 'Half day (other half paid)'],
  ['LOP', 'Loss of pay'], ['WO', 'Week off'], ['PH', 'Public holiday'],
];

const box = {
  background: '#ffffff', border: '1px solid var(--color-hairline)', borderRadius: 16, padding: '18px 20px',
  marginTop: 22, boxShadow: '0 2px 10px rgba(0,0,0,0.05)',
};
const muted = { color: 'var(--color-ink-muted)', fontSize: '0.81rem', lineHeight: 1.6 };

// Cell tint by day type: a plain present day stays quiet so the exceptions (leave, LOP, holidays) are what the eye finds.
const cellTint = (d) => {
  if (!d.employed) return 'repeating-linear-gradient(45deg,#f8fafc,#f8fafc 6px,#f1f5f9 6px,#f1f5f9 12px)';
  if (d.lop > 0) return '#fff7ed';
  if (d.holiday) return '#eff6ff';
  if (d.weekend) return '#f8fafc';
  if (d.code === 'P') return 'var(--color-success-light)';
  return '#ffffff';
};

function Cell({ d, staff = false }) {
  const style = d.code ? CODE_STYLE[d.code] : null;
  const quiet = d.code === 'P' || d.code === 'WO';
  const why = d.holiday ? `holiday: ${d.holiday}` : d.weekend ? 'weekend' : 'working day';
  const title = !d.employed
    ? `${longDay(d)} – ${staff ? 'before they joined or after their last working day' : 'before you joined or after your last working day'}`
    : `${longDay(d)} – ${d.label || 'nothing recorded'} (${why})`;
  return (
    <div
      data-testid="day-cell" data-date={d.date} data-code={d.code || ''} data-employed={String(d.employed)}
      data-lop={d.lop > 0 ? String(d.lop) : ''} title={title} aria-label={title}
      style={{
        aspectRatio: '1 / 0.82', minHeight: 48, borderRadius: 10, padding: '6px 4px', textAlign: 'center',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
        border: d.lop > 0 ? '1.5px solid #ea580c' : '1px solid transparent',
        background: cellTint(d),
        opacity: d.employed ? 1 : 0.55,
      }}
    >
      <div style={{ fontSize: '0.92rem', fontWeight: 700, lineHeight: 1, color: 'var(--color-ink)' }}>
        {dayNum(d.date)}
        {(dayNum(d.date) === 1 || d.isFirst) && <span style={{ fontSize: '0.62rem', fontWeight: 500, color: 'var(--color-ink-muted)' }}> {monthAbbr(d.date)}</span>}
      </div>
      {d.employed && d.code && (
        <div style={{
          display: 'inline-block', minWidth: 22, padding: '1px 5px', borderRadius: 6, lineHeight: 1.3,
          fontSize: '0.62rem', fontWeight: 800,
          background: quiet ? 'transparent' : style.bg, color: style.fg, opacity: quiet ? 0.8 : 1,
        }}>{d.code}</div>
      )}
      {d.employed && d.holiday && (
        <div style={{ maxWidth: '100%', fontSize: '0.56rem', color: '#1d4ed8', lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.holiday}</div>
      )}
    </div>
  );
}

export default function AttendanceDaysCard({ month, year, endpoint = '/employee/attendance/days', params = {}, audience = 'self' }) {
  // audience 'self' = the employee looking at their own month; 'staff' = HR or a manager looking at one employee's month
  // (same data, same rules - only the wording changes, since "ask HR" makes no sense to HR).
  const staff = audience === 'staff';
  // { key, data } | { key, failed } - keyed by the month it answers, so a late answer for a month the employee has
  // already left is never shown against the new one.
  const [result, setResult] = useState(null);
  const paramsKey = JSON.stringify(params);          // a new {} each render must not re-fetch: depend on its text, not its identity
  const key = `${endpoint}-${month}-${year}-${paramsKey}`;

  useEffect(() => {
    let cancelled = false;
    api.get(endpoint, { params: { month, year, ...JSON.parse(paramsKey) } })
      .then(({ data }) => { if (!cancelled) setResult({ key, data }); })
      .catch(() => { if (!cancelled) setResult({ key, failed: true }); });
    return () => { cancelled = true; };
  }, [endpoint, month, year, paramsKey, key]);

  if (!result || result.key !== key) return null;

  if (result.failed) {
    return <div data-testid="attendance-days-note" style={{ ...box, ...muted }}>The day-by-day view could not be loaded just now.</div>;
  }

  const data = result.data;
  if (!data || data.available !== true) {
    // "Under review" is already explained by the page itself; anything the server did not describe renders nothing.
    if (data && data.reason === 'NOT_RECORDED') {
      return (
        <div data-testid="attendance-days-note" style={{ ...box, ...muted }}>
          <strong style={{ color: 'var(--color-ink)' }}>Day by day</strong> · The days of this month were not kept — it was recorded
          as monthly totals only, and the month had leave or loss of pay, so the totals alone cannot tell which dates they fell on.
          The totals above are the ones used for pay.{' '}
          {staff
            ? 'To see the dates, load the day-wise attendance sheet (or re-sync from HRMS) for this month.'
            : 'If you need the dates, ask HR to load the day-wise sheet for this month.'}
        </div>
      );
    }
    return null;
  }

  const days = (data.days || []).map((d, i) => ({ ...d, isFirst: i === 0 }));
  const lead = days.length ? days[0].dayOfWeek - 1 : 0;
  const lopDays = days.filter((d) => d.employed && d.lop > 0);
  const offLop = lopDays.filter((d) => d.weekend || d.holiday);
  // Once HR has changed the monthly totals the record counts as reviewed: the days are shown as they were loaded, with the
  // note below saying the monthly figures decide the pay - not with an alarm about marks HR has already looked at.
  const partial = data.partial === true;
  const alarm = offLop.length > 0 && !data.adjustedByHr;
  const used = new Set(days.filter((d) => d.employed).map((d) => d.code).filter(Boolean));
  const holidays = days.filter((d) => d.employed && d.holiday);

  return (
    <section data-testid="attendance-days" style={box}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
        <CalendarDays size={17} color="var(--color-primary)" />
        <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: 'var(--color-ink)' }}>Day by day</h2>
        <span style={muted}>{fmtRange(data.cycleStart, data.cycleEnd)}</span>
      </div>

      <div data-testid="attendance-days-totals" style={{ ...muted, marginBottom: 6 }}>
        {partial ? 'Recorded for this month: ' : 'These days add up to '}
        <strong>Present {fmtDays(data.fromDays.present)}</strong> · <strong>Absent {fmtDays(data.fromDays.paidLeave)}</strong>
        {' '}· <strong>LOP {fmtDays(data.fromDays.lop)}</strong>.
      </div>

      {partial && data.note && (
        <div data-testid="attendance-days-partial" role="note" style={{ ...muted, margin: '2px 0 8px', fontStyle: 'italic' }}>
          {data.note}{' '}
          {staff
            ? 'To see the dates, load the day-wise attendance sheet (or re-sync from HRMS) for this month.'
            : 'If you need the dates, ask HR to load the day-wise sheet for this month.'}
        </div>
      )}

      {data.derived && data.note && (
        <div data-testid="attendance-days-derived" role="note" style={{ ...muted, margin: '2px 0 8px', fontStyle: 'italic' }}>
          {data.note}
        </div>
      )}

      {(data.adjustedByHr || !data.matchesTotals) && (
        <div data-testid="attendance-days-caution" role="note" style={{
          background: 'var(--color-warning-light)', borderRadius: 10, padding: '9px 12px', margin: '8px 0',
          fontSize: '0.8rem', color: 'var(--color-ink)', lineHeight: 1.6,
        }}>
          {data.adjustedByHr
            ? `HR adjusted ${staff ? 'the' : 'your'} monthly totals after this day-by-day record was loaded, so the days below may not add up to the monthly figures. The monthly figures are the ones used for pay.`
            : `These days add up to a different total than the monthly figures above. The monthly figures are the ones used for pay${staff ? ' — check the day-wise sheet.' : ' — please ask HR if this looks wrong.'}`}
        </div>
      )}

      {partial ? null : lopDays.length === 0 ? (
        <div data-testid="attendance-days-lop" style={{ ...muted, margin: '6px 0 10px' }}>No loss-of-pay day in this cycle.</div>
      ) : (
        <div data-testid="attendance-days-lop" style={{ ...muted, margin: '6px 0 10px' }}>
          <strong style={{ color: 'var(--color-ink)' }}>LOP on:</strong>{' '}
          {lopDays.map((d) => `${longDay(d)}${d.lop < 1 ? ' (half day)' : ''}`).join(', ')}.
          {offLop.length === 0 && <span style={{ color: 'var(--color-success)', fontWeight: 700 }}> All on working days ✓</span>}
        </div>
      )}
      {alarm && (
        <div data-testid="attendance-days-warning" role="alert" style={{
          background: 'var(--color-danger-light)', color: 'var(--color-danger)', borderRadius: 10, padding: '9px 12px',
          margin: '0 0 10px', fontSize: '0.8rem', lineHeight: 1.6, fontWeight: 600,
        }}>
          Loss of pay is marked on {offLop.map((d) => `${longDay(d)} (${d.holiday ? `holiday: ${d.holiday}` : 'weekend'})`).join(', ')}.
          Weekends and public holidays are paid days — {staff ? 'please check this before the month is locked.' : 'please ask HR to check this.'}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, maxWidth: 640, margin: '12px 0 0' }}>
        {WEEKDAYS.map((w) => (
          <div key={w} style={{ textAlign: 'center', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--color-ink-muted)', paddingBottom: 2 }}>{w}</div>
        ))}
        {Array.from({ length: lead }, (_, i) => <div key={`lead-${i}`} aria-hidden="true" />)}
        {days.map((d) => <Cell key={d.date} d={d} staff={staff} />)}
      </div>

      {holidays.length > 0 && (
        // the full names, for a phone where a cell is too narrow to hold one
        <div data-testid="attendance-days-holidays" style={{ ...muted, marginTop: 10 }}>
          <strong style={{ color: 'var(--color-ink)' }}>Holidays:</strong>{' '}
          {holidays.map((d) => `${d.holiday} (${longDay(d)})`).join(', ')}.
        </div>
      )}

      <div data-testid="attendance-days-legend" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 12 }}>
        {LEGEND.filter(([code]) => used.has(code)).map(([code, label]) => (
          <span key={code} style={{ ...muted, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{
              padding: '0 5px', borderRadius: 5, fontSize: '0.64rem', fontWeight: 800,
              background: CODE_STYLE[code].bg, color: CODE_STYLE[code].fg,
            }}>{code}</span>{label}
          </span>
        ))}
      </div>
      {used.has('A') && <AbsentNote />}
    </section>
  );
}
