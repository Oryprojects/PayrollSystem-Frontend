import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion as Motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, PartyPopper, CalendarOff } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';

// ── Color tokens ─────────────────────────────────────────────────────────────
const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  text: 'var(--color-ink)', muted: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const TYPE_STYLE = {
  NATIONAL: { bg: '#f4e3de', txt: '#a63d2c' },
  REGIONAL: { bg: '#f7e7cd', txt: '#c97f1e' },
  COMPANY:  { bg: C.greenL,  txt: '#15803d' },
};
const typeStyle = (t) => TYPE_STYLE[t] || { bg: C.bg, txt: C.muted };
const typeLabel = (t) => t ? t.charAt(0) + t.slice(1).toLowerCase() : 'Holiday';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAY_ABBR = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function toISO(y, m, d) { return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function stripTime(d) { const c = new Date(d); c.setHours(0, 0, 0, 0); return c; }
function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function isWeekend(d) { const g = d.getDay(); return g === 0 || g === 6; }
function isLongWeekend(d) { if (isWeekend(d)) return false; const g = d.getDay(); return g === 1 || g === 5; }
function daysBetween(a, b) { const MS = 86400000; return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / MS); }
function fmtShort(d) { return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); }

function Sk({ h = 80, r = 12 }) {
  return <div style={{ height: h, borderRadius: r, background: 'var(--color-hairline)', animation: 'sk 1.5s ease-in-out infinite alternate' }} />;
}

export default function UserHolidays() {
  const today = useMemo(() => stripTime(new Date()), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/employee/holidays', { params: { year } });
      setHolidays(Array.isArray(data) ? data : []);
    } catch {
      // A fetch failure used to render the same empty calendar as a genuinely
      // holiday-free year — surface it instead of hiding it.
      toast.error('Could not load the holiday calendar. Please try again.');
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => { load(); }, [load]);

  const byDate = useMemo(() => {
    const m = new Map();
    holidays.forEach(h => m.set(h.date, h));
    return m;
  }, [holidays]);

  const visible = useCallback((h) => filter === 'ALL' || h.type === filter, [filter]);

  const upcoming = useMemo(() => holidays
    .filter(h => parseISO(h.date) >= today && visible(h))
    .sort((a, b) => a.date.localeCompare(b.date)), [holidays, visible, today]);

  const nextHoliday = useMemo(() => holidays
    .filter(h => parseISO(h.date) >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0], [holidays, today]);

  const observedCount = holidays.filter(h => parseISO(h.date) < today).length;

  const prevMonth = () => { if (month === 1) { setMonth(12); setYear(y => y - 1); } else setMonth(m => m - 1); };
  const nextMonth = () => { if (month === 12) { setMonth(1); setYear(y => y + 1); } else setMonth(m => m + 1); };
  const goToday = () => { setYear(today.getFullYear()); setMonth(today.getMonth() + 1); };

  // ── Month grid ───────────────────────────────────────────────────────────
  const cells = useMemo(() => {
    const firstDow = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const prevDays = new Date(year, month - 1, 0).getDate();
    const list = [];
    for (let i = firstDow - 1; i >= 0; i--) {
      const pm = month === 1 ? 12 : month - 1, py = month === 1 ? year - 1 : year;
      list.push({ day: prevDays - i, month: pm, year: py, other: true });
    }
    for (let d = 1; d <= daysInMonth; d++) list.push({ day: d, month, year, other: false });
    const needed = 42 - list.length;
    for (let d = 1; d <= needed; d++) {
      const nm = month === 12 ? 1 : month + 1, ny = month === 12 ? year + 1 : year;
      list.push({ day: d, month: nm, year: ny, other: true });
    }
    return list;
  }, [year, month]);

  const monthHolidayCount = holidays.filter(h => {
    const d = parseISO(h.date);
    return d.getFullYear() === year && d.getMonth() + 1 === month;
  }).length;

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>
      {/* ── Header ───────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginBottom: 24 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>Holiday Calendar</h1>
          <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>
            Company-wide public holidays for {year} — weekends and holidays never count toward Loss of Pay.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={prevMonth} style={navBtn}><ChevronLeft size={16} /></button>
          <span style={{ fontWeight: 700, color: C.text, minWidth: 150, textAlign: 'center', fontSize: '0.95rem' }}>
            {MONTHS[month - 1]} {year}
          </span>
          <button onClick={nextMonth} style={navBtn}><ChevronRight size={16} /></button>
          <button onClick={goToday} style={{ ...navBtn, width: 'auto', padding: '0 14px', fontSize: '0.78rem', fontWeight: 700 }}>Today</button>
        </div>
      </Motion.div>

      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20 }}>
          <Sk h={480} r={16} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Sk h={140} r={16} /><Sk h={100} r={16} /><Sk h={220} r={16} />
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {/* ── Main calendar ─────────────────────────── */}
          <div style={{ flex: '2 1 560px', minWidth: 320, background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, padding: 20 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', marginBottom: 6 }}>
              {DAY_ABBR.map((d, i) => (
                <div key={d} style={{ textAlign: 'center', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: (i === 0 || i === 6) ? '#dc3545' : C.muted, paddingBottom: 8 }}>{d}</div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 6 }}>
              {cells.map((c, idx) => {
                const iso = toISO(c.year, c.month, c.day);
                const date = new Date(c.year, c.month - 1, c.day);
                const hol = byDate.get(iso);
                const hidden = hol && !visible(hol);
                const wknd = isWeekend(date);
                const isToday = sameDay(date, today);
                const ts = hol ? typeStyle(hol.type) : null;
                return (
                  <div key={idx} style={{
                    minHeight: 78, borderRadius: 10, padding: '7px 8px',
                    border: `1px solid ${C.border}`,
                    background: c.other ? 'transparent' : (hol && !hidden ? ts.bg : (wknd ? '#f4f5f8' : C.white)),
                    borderColor: c.other ? 'transparent' : C.border,
                    boxShadow: isToday && !c.other ? `inset 0 0 0 2px ${C.blue}` : 'none',
                    opacity: c.other ? 0.45 : (hidden ? 0.35 : 1),
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: isToday ? 800 : 600, color: c.other ? C.muted : (wknd ? '#dc3545' : C.text), fontVariantNumeric: 'tabular-nums' }}>{c.day}</span>
                      {isToday && !c.other && <span style={{ fontSize: '0.55rem', fontWeight: 700, background: C.blue, color: '#fff', borderRadius: 4, padding: '1px 5px' }}>TODAY</span>}
                    </div>
                    {hol && !c.other && !hidden && (
                      <div style={{ marginTop: 5 }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 700, color: ts.txt, lineHeight: 1.25 }}>{hol.name}</div>
                        {isLongWeekend(date) && <div style={{ fontSize: '0.58rem', fontWeight: 600, color: C.muted, marginTop: 2 }}>+ long weekend</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {monthHolidayCount === 0 && (
              <p style={{ marginTop: 14, fontSize: '0.8rem', color: C.muted, textAlign: 'center' }}>No holidays in {MONTHS[month - 1]} {year}.</p>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 16, paddingTop: 14, borderTop: `1px solid ${C.border}`, fontSize: '0.74rem', color: C.muted }}>
              <Legend color="#a63d2c" label="National" />
              <Legend color="#c97f1e" label="Regional" />
              <Legend color="#15803d" label="Company" />
              <Legend color="#dc3545" label="Weekend" swatch="#f4f5f8" border="#dc3545" />
              <Legend color={C.blue} label="Today" ring />
            </div>
          </div>

          {/* ── Rail ───────────────────────────────────── */}
          <div style={{ flex: '1 1 280px', minWidth: 260, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Next holiday */}
            <div style={{ background: 'linear-gradient(135deg,#1E3A5F,#16233F)', borderRadius: 16, padding: 18, color: '#fff' }}>
              <div style={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', opacity: 0.7, display: 'flex', alignItems: 'center', gap: 6 }}>
                <PartyPopper size={13} /> Next holiday
              </div>
              {nextHoliday ? (
                <>
                  <div style={{ fontSize: '1.7rem', fontWeight: 800, marginTop: 8, fontVariantNumeric: 'tabular-nums' }}>
                    {daysBetween(today, parseISO(nextHoliday.date))}
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, opacity: 0.75, marginLeft: 6 }}>days away</span>
                  </div>
                  <div style={{ borderTop: '1px dashed rgba(255,255,255,0.3)', margin: '12px 0' }} />
                  <div style={{ fontSize: '1.02rem', fontWeight: 700 }}>{nextHoliday.name}</div>
                  <div style={{ fontSize: '0.78rem', opacity: 0.8, marginTop: 3 }}>{fmtShort(parseISO(nextHoliday.date))}</div>
                  <span style={{ display: 'inline-block', marginTop: 10, fontSize: '0.68rem', fontWeight: 700, background: 'rgba(255,255,255,0.16)', borderRadius: 20, padding: '3px 10px' }}>
                    {typeLabel(nextHoliday.type)}
                  </span>
                </>
              ) : (
                <div style={{ marginTop: 10, fontSize: '0.85rem' }}>No more holidays left in {year}.</div>
              )}
            </div>

            {/* Stats */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
              <Stat n={holidays.length} label={`Total ${year}`} />
              <Stat n={observedCount} label="Observed" />
              <Stat n={holidays.length - observedCount} label="Remaining" />
            </div>

            {/* Filters */}
            <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: 14 }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.muted, marginBottom: 10 }}>Filter by type</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['ALL', 'NATIONAL', 'REGIONAL', 'COMPANY'].map(t => (
                  <button key={t} onClick={() => setFilter(t)} style={{
                    border: `1px solid ${filter === t ? C.text : C.border}`,
                    background: filter === t ? C.text : 'transparent',
                    color: filter === t ? '#fff' : C.muted,
                    fontSize: '0.72rem', fontWeight: 600, padding: '5px 11px', borderRadius: 20, cursor: 'pointer',
                  }}>
                    {t === 'ALL' ? 'All' : typeLabel(t)}
                  </button>
                ))}
              </div>
            </div>

            {/* Upcoming list */}
            <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: 14 }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: C.muted, marginBottom: 10 }}>Upcoming holidays</div>
              {upcoming.length === 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '18px 6px', color: C.muted }}>
                  <CalendarOff size={26} />
                  <span style={{ fontSize: '0.78rem', textAlign: 'center' }}>
                    No {filter === 'ALL' ? '' : typeLabel(filter).toLowerCase() + ' '}holidays left to show.
                  </span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {upcoming.map(h => {
                    const d = parseISO(h.date);
                    const ts = typeStyle(h.type);
                    return (
                      <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 2px', borderBottom: `1px solid ${C.border}` }}>
                        <div style={{ width: 42, height: 42, borderRadius: 10, background: ts.bg, color: ts.txt, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <span style={{ fontSize: '0.9rem', fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{d.getDate()}</span>
                          <span style={{ fontSize: '0.52rem', fontWeight: 700, textTransform: 'uppercase', marginTop: 2 }}>{MONTH_ABBR[d.getMonth()]}</span>
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name}</div>
                          <div style={{ fontSize: '0.68rem', color: C.muted, marginTop: 1 }}>
                            {DAY_ABBR[d.getDay()]}{isLongWeekend(d) ? ' · long weekend' : ''}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ n, label }) {
  return (
    <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 8px', textAlign: 'center' }}>
      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: C.text, fontVariantNumeric: 'tabular-nums' }}>{n}</div>
      <div style={{ fontSize: '0.6rem', color: C.muted, textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: 2 }}>{label}</div>
    </div>
  );
}

function Legend({ color, label, swatch, border, ring }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ width: 11, height: 11, borderRadius: 3, background: swatch || color, border: `1.5px solid ${border || color}`, boxShadow: ring ? `inset 0 0 0 2px ${color}` : 'none', flexShrink: 0 }} />
      {label}
    </div>
  );
}

const navBtn = {
  width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  background: C.white, border: `1px solid ${C.border}`, borderRadius: 8, cursor: 'pointer', color: C.text,
};
