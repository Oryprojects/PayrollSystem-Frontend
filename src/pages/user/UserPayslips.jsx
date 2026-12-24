import { useState, useEffect, useCallback, useMemo } from 'react';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  Send, CheckCircle, ArrowRight, ArrowLeft,
  RefreshCw, History, X, Shield, Mail,
} from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { canonMonth } from '../../utils/monthName';
import { formatINR } from '../../utils/formatINR';
import { formatDateTimeIST, formatCalendarDate } from '../../utils/dateTime';
import { SalaryRevisedNote } from '../../components/common/SalaryRevisedBadge';
import { salaryRevisedText } from '../../utils/salaryRevised';

// The one way this page shows the moment a payslip was requested: IST, to the second, with the zone written out - so the
// success screen and My Download History can be compared character for character (BUG-003).
const fmtRequestTime = (t) => formatDateTimeIST(t, { second: '2-digit' });

const C = {
  blue: 'var(--color-primary)', blueL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  violet: 'var(--color-primary)', violetL: '#f5f3ff',
  cyan: '#0891b2', cyanL: '#ecfeff',
  text: 'var(--color-ink)', textMid: 'var(--color-ink-muted)',
  muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

const fmt = formatINR;
const MONTHS    = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const FY_MONTHS = ['April','May','June','July','August','September','October','November','December','January','February','March'];

const PURPOSES = [
  { id: 'personal',  label: 'Personal Records',   emoji: '📁', desc: 'For personal file keeping',    color: C.blue   },
  { id: 'bank_loan', label: 'Bank / Loan',         emoji: '🏦', desc: 'Bank or NBFC requirement',     color: C.green  },
  { id: 'visa',      label: 'Visa Application',    emoji: '✈️', desc: 'Embassy or consulate',         color: C.violet },
  { id: 'tax_itr',   label: 'Tax / ITR Filing',    emoji: '📋', desc: 'Annual income tax return',     color: C.amber  },
  { id: 'rental',    label: 'Rental / HRA Proof',  emoji: '🏠', desc: 'House rent or HRA claim',      color: C.cyan   },
  { id: 'other',     label: 'Other Purpose',       emoji: '📎', desc: 'Any other valid purpose',      color: C.muted  },
];

function getPayslipFY(month, year) {
  const idx = MONTHS.indexOf(canonMonth(month));
  return idx >= 3
    ? `FY ${year}-${String(year + 1).slice(2)}`
    : `FY ${year - 1}-${String(year).slice(2)}`;
}

function getFYRange(fy) {
  const m = fy.match(/FY (\d{4})-(\d{2})/);
  if (!m) return '';
  return `1 Apr ${m[1]} – 31 Mar 20${m[2]}`;
}

// ── Step Progress ─────────────────────────────────────────────────────────────
function StepProgress({ step }) {
  const steps = [
    { n: 1, label: 'Year' },
    { n: 2, label: 'Month' },
    { n: 3, label: 'Purpose' },
    { n: 4, label: 'Confirm' },
  ];
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 32 }}>
      {steps.map((s, i) => {
        const done   = step > s.n;
        const active = step === s.n;
        return (
          <div key={s.n} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
              <Motion.div
                animate={{
                  background: done || active ? C.blue : 'var(--color-hairline)',
                  color: done || active ? '#fff' : C.faint,
                  boxShadow: active ? `0 0 0 5px ${C.blue}28` : 'none',
                }}
                transition={{ duration: 0.2 }}
                style={{ width: 38, height: 38, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '0.85rem' }}
              >
                {done ? <CheckCircle size={17} color="#fff" /> : s.n}
              </Motion.div>
              <div style={{ marginTop: 6, fontSize: '0.67rem', fontWeight: active ? 700 : 500, color: active ? C.blue : done ? C.text : C.faint, whiteSpace: 'nowrap' }}>
                {s.label}
              </div>
            </div>
            {i < steps.length - 1 && (
              <Motion.div
                animate={{ background: step > s.n ? C.blue : 'var(--color-hairline)' }}
                transition={{ duration: 0.3 }}
                style={{ height: 2, flex: 1, margin: '0 6px', marginBottom: 22 }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Selection Crumb ────────────────────────────────────────────────────────────
function SelectionCrumb({ sel, payslip }) {
  const parts = [
    sel.fy      && { k: 'Year',    v: sel.fy },
    sel.month   && { k: 'Month',   v: sel.month },
    sel.purpose && { k: 'Purpose', v: PURPOSES.find(p => p.id === sel.purpose)?.label },
    payslip     && { k: 'Net Pay', v: fmt(payslip.netSalary) },
  ].filter(Boolean);

  if (!parts.length) return null;
  return (
    <Motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      style={{
        background: C.blue, borderRadius: 12, padding: '11px 20px',
        display: 'flex', flexWrap: 'wrap', gap: 0, marginBottom: 26,
        boxShadow: '0 4px 18px rgba(59,130,246,0.28)',
      }}
    >
      {parts.map((p, i) => (
        <div key={p.k} style={{ display: 'flex', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '0.58rem', color: 'rgba(255,255,255,0.55)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em' }}>{p.k}</div>
            <div style={{ fontSize: '0.81rem', color: '#fff', fontWeight: 700 }}>{p.v}</div>
          </div>
          {i < parts.length - 1 && (
            <div style={{ width: 1, height: 28, background: 'rgba(255,255,255,0.2)', margin: '0 18px' }} />
          )}
        </div>
      ))}
    </Motion.div>
  );
}

// ── Step 1: Financial Year ─────────────────────────────────────────────────────
function StepFY({ fyList, fyMap, selected, onSelect }) {
  const GRADS = [
    'linear-gradient(135deg,var(--color-ink) 0%,#1e3a5f 100%)',
    'linear-gradient(135deg,#1a0533 0%,#3b0764 100%)',
    'linear-gradient(135deg,#0c1a12 0%,#14532d 100%)',
    'linear-gradient(135deg,#1c0f00 0%,#451a03 100%)',
  ];
  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 26 }}>
        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: C.text }}>Select Financial Year</div>
        <div style={{ color: C.muted, fontSize: '0.85rem', marginTop: 5 }}>
          Indian FY runs April to March — choose the year for your payslip
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>
        {fyList.map((fy, i) => {
          const slips    = fyMap[fy] || [];
          // p.netSalary is a BigDecimal serialized as a STRING by the backend
          // (CLAUDE.md §6.4) — coerce with Number() before summing, or `+` on
          // string operands concatenates instead of adding once there is more
          // than one payslip in the year (e.g. "45000.00" + "50000.00" ->
          // "045000.0050000.00", which Number() then reads back as NaN).
          const totalNet = slips.reduce((s, p) => s + (Number(p.netSalary) || 0), 0);
          const active   = selected === fy;
          return (
            <Motion.div
              key={fy}
              whileHover={{ y: -6, boxShadow: '0 20px 56px rgba(0,0,0,0.24)' }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onSelect(fy)}
              style={{
                borderRadius: 18, padding: '24px 22px', cursor: 'pointer', position: 'relative', overflow: 'hidden',
                background: active ? 'linear-gradient(135deg,var(--color-primary-hover) 0%,var(--color-primary) 100%)' : GRADS[i % GRADS.length],
                border: `2px solid ${active ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.05)'}`,
                boxShadow: active ? '0 12px 40px rgba(37,99,235,0.42)' : '0 4px 18px rgba(0,0,0,0.2)',
                transition: 'box-shadow 0.2s',
              }}
            >
              <div style={{ position: 'absolute', top: -18, right: -18, width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.04)' }} />
              {active && <div style={{ position: 'absolute', top: 13, right: 13 }}><CheckCircle size={19} color="#fff" /></div>}
              <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.45)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 7 }}>Financial Year</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#fff', marginBottom: 3 }}>{fy}</div>
              <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.4)', marginBottom: 18 }}>{getFYRange(fy)}</div>
              <div style={{ display: 'flex', gap: 22 }}>
                <div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fff' }}>{slips.length}</div>
                  <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.45)', fontWeight: 500 }}>Payslips</div>
                </div>
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: '#fff' }}>{fmt(totalNet)}</div>
                  <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.45)', fontWeight: 500 }}>Total Net</div>
                </div>
              </div>
            </Motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ── Step 2: Month ──────────────────────────────────────────────────────────────
function StepMonth({ fyPayslips, selected, onSelect }) {
  const { isMobile, isTablet } = useBreakpoint();
  const monthMap = {};
  fyPayslips.forEach(p => { const k = canonMonth(p.month); if (k) monthMap[k] = p; });

  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 26 }}>
        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: C.text }}>Select Month</div>
        <div style={{ color: C.muted, fontSize: '0.85rem', marginTop: 5 }}>
          Only months with a processed payslip are available
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : (isTablet ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)'), gap: 11 }}>
        {FY_MONTHS.map(month => {
          const ps        = monthMap[month];
          const available = !!ps;
          const active    = selected === month;
          return (
            <Motion.div
              key={month}
              whileHover={available ? { y: -4, boxShadow: '0 12px 30px rgba(0,0,0,0.10)' } : {}}
              whileTap={available ? { scale: 0.96 } : {}}
              onClick={() => available && onSelect(month)}
              style={{
                borderRadius: 13, padding: '15px 10px', textAlign: 'center',
                cursor: available ? 'pointer' : 'not-allowed',
                background: active ? C.blue : available ? C.white : '#f8fafc',
                border: `2px solid ${active ? C.blue : available ? C.border : '#f0f4f8'}`,
                boxShadow: active ? '0 8px 24px rgba(59,130,246,0.3)' : available ? '0 2px 8px rgba(0,0,0,0.04)' : 'none',
                opacity: available ? 1 : 0.42,
                transition: 'all 0.14s',
                position: 'relative',
              }}
            >
              {active && (
                <div style={{ position: 'absolute', top: 6, right: 6 }}>
                  <CheckCircle size={13} color="#fff" />
                </div>
              )}
              <div style={{ fontSize: '0.92rem', fontWeight: 800, color: active ? '#fff' : available ? C.text : C.faint, marginBottom: 4 }}>
                {month.slice(0, 3)}
              </div>
              {available ? (
                <>
                  <div style={{ fontSize: '0.65rem', fontWeight: 600, color: active ? 'rgba(255,255,255,0.8)' : C.green }}>
                    {fmt(ps.netSalary)}
                  </div>
                  {ps.salaryRevised && (
                    <div data-testid="month-revised" title={salaryRevisedText(ps.salaryRevised)}
                      style={{ marginTop: 4, fontSize: '0.6rem', fontWeight: 800, color: active ? '#fff' : '#B45309' }}>
                      ★ {ps.salaryRevised.conversion ? 'Now Full-Time' : 'Salary revised'}
                    </div>
                  )}
                </>
              ) : (
                <div style={{ fontSize: '0.58rem', color: C.faint, fontWeight: 500 }}>N/A</div>
              )}
            </Motion.div>
          );
        })}
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 18, justifyContent: 'center', flexWrap: 'wrap' }}>
        {[
          { bg: C.white, border: C.border, label: 'Available', op: 1 },
          { bg: '#f8fafc', border: '#f0f4f8', label: 'Not Available', op: 0.42 },
          { bg: C.blue,   border: C.blue,   label: 'Selected', op: 1 },
        ].map(l => (
          <div key={l.label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.72rem', color: C.muted }}>
            <div style={{ width: 10, height: 10, borderRadius: 3, background: l.bg, border: `2px solid ${l.border}`, opacity: l.op }} />
            {l.label}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Step 3: Purpose ────────────────────────────────────────────────────────────
function StepPurpose({ selected, onSelect }) {
  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 26 }}>
        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: C.text }}>Purpose of Request</div>
        <div style={{ color: C.muted, fontSize: '0.85rem', marginTop: 5 }}>
          Required for audit compliance — your payslip will be sent to your registered company email
        </div>
      </div>

      {/* Email delivery notice */}
      <div style={{ background: 'var(--color-primary-light)', borderRadius: 11, padding: '12px 16px', border: '1px solid var(--color-primary-light)', display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 20 }}>
        <Mail size={15} color={C.blue} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: '0.78rem', color: 'var(--color-primary-hover)', lineHeight: 1.55 }}>
          For security, payslips are <strong>not downloaded directly</strong>. Your PDF will be sent as an attachment to your registered company email address.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 11 }}>
        {PURPOSES.map(p => {
          const active = selected === p.id;
          return (
            <Motion.div
              key={p.id}
              whileHover={{ y: -4, boxShadow: '0 14px 36px rgba(0,0,0,0.09)' }}
              whileTap={{ scale: 0.96 }}
              onClick={() => onSelect(p.id)}
              style={{
                borderRadius: 14, padding: '18px 16px', cursor: 'pointer', position: 'relative',
                background: active ? `${p.color}0d` : C.white,
                border: `2px solid ${active ? p.color : C.border}`,
                boxShadow: active ? `0 6px 20px ${p.color}22` : '0 2px 8px rgba(0,0,0,0.04)',
                transition: 'all 0.14s',
              }}
            >
              {active && (
                <div style={{ position: 'absolute', top: 10, right: 10 }}>
                  <CheckCircle size={14} color={p.color} />
                </div>
              )}
              <div style={{ fontSize: '1.5rem', marginBottom: 10 }}>{p.emoji}</div>
              <div style={{ fontWeight: 700, color: C.text, fontSize: '0.85rem', marginBottom: 3 }}>{p.label}</div>
              <div style={{ fontSize: '0.71rem', color: C.muted }}>{p.desc}</div>
            </Motion.div>
          );
        })}
      </div>
    </div>
  );
}

// ── Step 4: Confirm ────────────────────────────────────────────────────────────
// Ticks once a second so the Confirm step shows the real IST time instead of a placeholder.
function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function StepConfirm({ sel, payslip, downloading, onDownload }) {
  const { isMobile } = useBreakpoint();
  const now = useNow();
  const purpose  = PURPOSES.find(p => p.id === sel.purpose);
  const pctPaid  = payslip?.grossSalary > 0 ? Math.round((payslip.netSalary / payslip.grossSalary) * 100) : 0;

  return (
    <div>
      <div style={{ textAlign: 'center', marginBottom: 26 }}>
        <div style={{ fontSize: '1.35rem', fontWeight: 800, color: C.text }}>Review & Confirm</div>
        <div style={{ color: C.muted, fontSize: '0.85rem', marginTop: 5 }}>
          Verify your request before downloading
        </div>
      </div>

      <SalaryRevisedNote revised={payslip?.salaryRevised} />

      {/* Order card */}
      <div style={{ background: C.white, borderRadius: 18, border: `1px solid ${C.border}`, overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.07)', marginBottom: 18 }}>
        {/* Dark header */}
        <div style={{ background: 'linear-gradient(135deg,var(--color-ink) 0%,#1e3a5f 100%)', padding: '22px 26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.45)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
                Salary Slip Request
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#fff' }}>{sel.month} {payslip?.year}</div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.45)', marginTop: 4 }}>{sel.fy} · {getFYRange(sel.fy)}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.45)', fontWeight: 500, marginBottom: 4 }}>Net Salary</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#fff', letterSpacing: '-0.02em' }}>{fmt(payslip?.netSalary)}</div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '20px 26px' }}>
          {/* Salary row */}
          <div style={{ display: 'flex', gap: 28, marginBottom: 18, paddingBottom: 18, borderBottom: `1px solid ${C.border}`, flexWrap: 'wrap' }}>
            {[
              { label: 'Gross',        value: fmt(payslip?.grossSalary),     color: C.green },
              { label: 'Deductions',   value: `−${fmt(payslip?.totalDeductions)}`, color: C.red  },
              { label: 'LOP Days',     value: payslip?.lopDays > 0 ? `${payslip.lopDays}d` : 'None', color: payslip?.lopDays > 0 ? C.amber : C.faint },
              { label: 'Take-home',    value: `${pctPaid}%`, color: C.blue },
            ].map(f => (
              <div key={f.label}>
                <div style={{ fontSize: '0.65rem', color: C.faint, fontWeight: 500, marginBottom: 3 }}>{f.label}</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: f.color }}>{f.value}</div>
              </div>
            ))}
          </div>

          {/* Details grid */}
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
            <div style={{ background: C.bg, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: '0.62rem', color: C.faint, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Request Details</div>
              {[
                { l: 'Format',       v: 'PDF Document' },
                { l: 'Purpose',      v: purpose?.label || '—' },
              ].map(f => (
                <div key={f.l} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.77rem', marginBottom: 5 }}>
                  <span style={{ color: C.muted }}>{f.l}</span>
                  <span style={{ fontWeight: 600, color: C.text, textAlign: 'right' }}>{f.v}</span>
                </div>
              ))}
              {/* The real send time is stamped by the server when you press Send; until then show the actual time now, in IST. */}
              <div style={{ fontSize: '0.77rem', marginBottom: 2 }}>
                <div style={{ color: C.muted }}>Time now (IST)</div>
                <div data-testid="confirm-time-now" style={{ fontWeight: 600, color: C.text, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
                  {fmtRequestTime(now)}
                </div>
                <div style={{ color: C.faint, fontSize: '0.68rem', marginTop: 3, lineHeight: 1.4 }}>
                  The exact send time is recorded when you press Send.
                </div>
              </div>
            </div>
            <div style={{ background: C.bg, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: '0.62rem', color: C.faint, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>Payslip Info</div>
              {[
                { l: 'Status',    v: payslip?.status || '—' },
                { l: 'Delivery',  v: 'Sent to company email' },
                { l: 'Pay Date',  v: payslip?.payDate ? formatCalendarDate(payslip.payDate, { dateStyle: 'medium' }, 'en-IN') : '—' },
              ].map(f => (
                <div key={f.l} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.77rem', marginBottom: 5 }}>
                  <span style={{ color: C.muted }}>{f.l}</span>
                  <span style={{ fontWeight: 600, color: C.text }}>{f.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Audit notice */}
      <div style={{ background: 'var(--color-success-light)', borderRadius: 10, padding: '12px 16px', border: '1px solid #bbf7d0', display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 20 }}>
        <Shield size={15} color={C.green} style={{ flexShrink: 0, marginTop: 1 }} />
        <div style={{ fontSize: '0.74rem', color: 'var(--color-success-text)', lineHeight: 1.55 }}>
          This download is securely logged with your employee ID, timestamp, IP address, and stated purpose — in compliance with company data security policy.
        </div>
      </div>

      {payslip?.year && (
        <Link to={`/employee/payslips/${payslip.year}/${MONTHS.indexOf(canonMonth(payslip.month)) + 1}`}
          style={{ display: 'block', textAlign: 'center', marginBottom: 14, color: C.blue, fontWeight: 700, fontSize: '0.86rem' }}>
          View payslip details
        </Link>
      )}

      {/* Send CTA */}
      <Motion.button
        whileHover={{ scale: 1.015, boxShadow: '0 14px 40px rgba(37,99,235,0.35)' }}
        whileTap={{ scale: 0.98 }}
        onClick={onDownload}
        disabled={downloading}
        style={{
          width: '100%', padding: '16px 0', borderRadius: 14, border: 'none',
          background: downloading ? '#93c5fd' : 'linear-gradient(135deg,var(--color-primary-hover) 0%,var(--color-primary) 100%)',
          color: '#fff', fontWeight: 800, fontSize: '1rem',
          cursor: downloading ? 'not-allowed' : 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          boxShadow: '0 6px 20px rgba(37,99,235,0.3)',
        }}
      >
        <Send size={18} />
        {downloading ? 'Sending to your email…' : 'Send Payslip to My Email'}
      </Motion.button>
    </div>
  );
}

// ── Success Screen ─────────────────────────────────────────────────────────────
function SuccessScreen({ payslip, sel, sentTo, sentAt, onReset }) {
  const purpose = PURPOSES.find(p => p.id === sel.purpose);
  const details = [
    { label: 'Period',  value: `${sel.month} ${payslip?.year}` },
    { label: 'Net Pay', value: fmt(payslip?.netSalary), strong: true },
    { label: 'Purpose', value: purpose?.label || '—' },
    // Same instant the server stored in My Download History (BUG-003), shown the same way.
    sentAt && { label: 'Sent At', value: fmtRequestTime(sentAt) },
  ].filter(Boolean);
  return (
    <Motion.div
      initial={{ opacity: 0, scale: 0.97, y: 16 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.38, ease: 'easeOut' }}
      style={{ maxWidth: 520, margin: '0 auto', padding: '8px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}
    >
      <Motion.div
        initial={{ scale: 0 }} animate={{ scale: 1 }}
        transition={{ delay: 0.14, type: 'spring', stiffness: 220 }}
        style={{ width: 64, height: 64, borderRadius: '50%', background: C.greenL, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16, boxShadow: '0 0 0 8px rgba(16,185,129,0.08)' }}
      >
        <CheckCircle size={34} color={C.green} />
      </Motion.div>

      <h2 style={{ color: C.text, fontSize: '1.4rem', fontWeight: 800, margin: '0 0 6px' }}>Payslip Sent!</h2>
      <p style={{ color: C.muted, fontSize: '0.88rem', margin: '0 0 14px', lineHeight: 1.6 }}>
        Your payslip for <strong style={{ color: C.text }}>{sel.month} {payslip?.year}</strong> ({sel.fy}) has been sent as a PDF attachment.
      </p>
      {sentTo && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: C.greenL, border: '1px solid #bbf7d0', borderRadius: 20, padding: '6px 16px', marginBottom: 20, fontSize: '0.8rem', color: 'var(--color-success-text)', fontWeight: 600, maxWidth: '100%', overflowWrap: 'anywhere' }}>
          <Mail size={13} color={C.green} style={{ flexShrink: 0 }} /> {sentTo}
        </div>
      )}

      {/* Request details */}
      <div style={{ width: '100%', background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden', marginBottom: 14, textAlign: 'left' }}>
        <div style={{ padding: '10px 18px', background: C.bg, borderBottom: `1px solid ${C.border}`, fontSize: '0.66rem', color: C.faint, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Request details
        </div>
        <div data-testid="request-details" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 16, padding: '16px 18px' }}>
          {details.map(f => (
            <div key={f.label}>
              <div style={{ fontSize: '0.68rem', color: C.faint, fontWeight: 500, marginBottom: 3 }}>{f.label}</div>
              <div style={{ fontWeight: 700, color: f.strong ? C.green : C.text, fontSize: f.strong ? '1.05rem' : '0.88rem' }}>{f.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Security Password Note */}
      <div style={{ width: '100%', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: '12px 16px', marginBottom: 14, display: 'flex', gap: 12, alignItems: 'flex-start', textAlign: 'left' }}>
        <Shield size={18} color="#b45309" style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <div style={{ fontWeight: 700, color: '#92400e', fontSize: '0.82rem', marginBottom: 2 }}>Password Protection</div>
          <div style={{ fontSize: '0.78rem', color: '#b45309', lineHeight: 1.55 }}>
            This PDF is password-protected. The email you just received includes a note
            telling you exactly which value to enter — the password scheme is configured
            by Ory Folks and can change, so check that note rather than assuming PAN.
          </div>
        </div>
      </div>

      <p style={{ color: C.muted, fontSize: '0.76rem', margin: '0 0 20px', lineHeight: 1.55 }}>
        Not in your inbox after a few minutes? Check your Junk / Spam folder. The same time is listed under My Downloads.
      </p>

      <Motion.button
        whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
        onClick={onReset}
        style={{ width: '100%', padding: '12px 24px', borderRadius: 11, border: 'none', background: C.blue, color: '#fff', fontWeight: 700, fontSize: '0.92rem', cursor: 'pointer', boxShadow: '0 4px 14px rgba(59,130,246,0.3)' }}
      >
        Download Another Payslip
      </Motion.button>
    </Motion.div>
  );
}

// ── Download History Modal ─────────────────────────────────────────────────────
function HistoryModal({ onClose }) {
  const [logs,    setLogs]    = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/employee/payslip-downloads')
      .then(r => {
        const list = Array.isArray(r.data) ? r.data : (Array.isArray(r.data?.downloads) ? r.data.downloads : []);
        setLogs(list);
      })
      .catch(() => {
        // A fetch failure used to render the same "No downloads yet" empty state
        // as a genuinely empty history — surface it instead.
        toast.error('Could not load your download history. Please try again.');
        setLogs([]);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15,23,42,0.5)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
    >
      <Motion.div
        onClick={e => e.stopPropagation()}
        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
        style={{ background: C.white, borderRadius: 18, width: '100%', maxWidth: 440, maxHeight: '80vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 60px rgba(0,0,0,0.22)' }}
      >
        <div style={{ padding: '20px 24px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <History size={17} color={C.blue} />
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: C.text }}>My Download History</h3>
          </div>
          <button onClick={onClose} style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={14} color={C.muted} />
          </button>
        </div>
        <div style={{ overflow: 'auto', padding: '8px 24px 20px' }}>
          {loading ? (
            [1,2,3].map(i => <div key={i} style={{ height: 52, borderRadius: 8, background: 'var(--color-hairline)', marginTop: 10, animation: 'sk 1.5s ease-in-out infinite alternate' }} />)
          ) : logs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0', color: C.faint }}>
              <History size={30} style={{ marginBottom: 10, opacity: 0.3 }} />
              <div style={{ fontSize: '0.87rem' }}>No downloads yet.</div>
            </div>
          ) : logs.map(log => {
            const purposeLabel = PURPOSES.find(p => p.id === log.purpose)?.label || log.purpose || 'Personal Records';
            return (
              <div key={log.id} style={{ padding: '12px 0', borderBottom: `1px solid ${C.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 700, color: C.text, fontSize: '0.84rem' }}>{log.downloadedMonth} {log.downloadedYear}</div>
                    <div data-testid="history-time" style={{ fontSize: '0.71rem', color: C.faint, marginTop: 2 }}>{fmtRequestTime(log.downloadedAt)}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    {log.emailCopySent && (
                      <span style={{ fontSize: '0.65rem', fontWeight: 600, color: C.green, background: C.greenL, padding: '2px 8px', borderRadius: 20 }}>
                        Email Sent
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ marginTop: 6 }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 600, color: C.violet, background: '#f5f3ff', padding: '2px 10px', borderRadius: 20 }}>
                    {purposeLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </Motion.div>
    </div>
  );
}

// ── Skeleton ──────────────────────────────────────────────────────────────────
function Sk({ h = 80, r = 12 }) {
  return <div style={{ height: h, borderRadius: r, background: 'var(--color-hairline)', animation: 'sk 1.5s ease-in-out infinite alternate' }} />;
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function UserPayslips() {
  const [step,        setStep]        = useState(1);
  const [sel,         setSel]         = useState({ fy: null, month: null, purpose: null });
  const [payslips,    setPayslips]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState(null);
  const [sending,     setSending]     = useState(false);
  const [sentTo,      setSentTo]      = useState(null);
  const [sentAt,      setSentAt]      = useState(null);
  const [showHistory, setShowHistory] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { data } = await api.get('/employee/payslips');
      setPayslips(Array.isArray(data) ? data : []);
    } catch {
      setError('Could not load payslips. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const fyMap = useMemo(() => {
    const map = {};
    payslips.forEach(p => {
      const fy = getPayslipFY(p.month, p.year);
      if (!map[fy]) map[fy] = [];
      map[fy].push(p);
    });
    return map;
  }, [payslips]);

  const fyList       = useMemo(() => Object.keys(fyMap).sort().reverse(), [fyMap]);
  const fyPayslips   = useMemo(() => sel.fy ? (fyMap[sel.fy] || []) : [], [fyMap, sel.fy]);
  const selectedPayslip = useMemo(
    () => sel.fy && sel.month ? fyPayslips.find(p => canonMonth(p.month) === sel.month) || null : null,
    [fyPayslips, sel]
  );

  const canNext = useMemo(() => {
    if (step === 1) return !!sel.fy;
    if (step === 2) return !!sel.month;
    if (step === 3) return !!sel.purpose;
    return false;
  }, [step, sel]);

  const update = (key, val) => setSel(prev => ({ ...prev, [key]: val }));
  const next   = ()         => setStep(s => s + 1);
  const back   = ()         => setStep(s => s - 1);

  const reset  = () => {
    setStep(1);
    setSel({ fy: null, month: null, purpose: null });
    setSentTo(null);
    setSentAt(null);
  };

  const handleDownload = useCallback(async () => {
    if (!selectedPayslip) return;
    setSending(true);
    try {
      const res = await api.post(
        `/employee/payslip/${selectedPayslip.employeeId}/${selectedPayslip.month}/${selectedPayslip.year}/download`,
        { purpose: sel.purpose }
      );
      setSentTo(res.data?.sentTo || null);
      setSentAt(res.data?.sentAt || null);
      setStep(5);
    } catch (err) {
      const msg = err.response?.data?.message || 'Could not send payslip. Please try again.';
      toast.error(msg);
    } finally {
      setSending(false);
    }
  }, [selectedPayslip, sel]);


  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.34 }}
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 28 }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>
            {step === 5 ? 'Payslip Sent' : 'Request Payslip'}
          </h1>
          <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.86rem' }}>
            {step < 5
              ? 'Select year → month → purpose → confirm to receive your salary statement by email'
              : 'Your payslip has been sent to your registered company email'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {step < 5 && (
            <Motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
              onClick={() => setShowHistory(true)}
              style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, cursor: 'pointer', fontSize: '0.83rem', color: C.muted, fontWeight: 500 }}>
              <History size={14} /> My Downloads
            </Motion.button>
          )}
          <Motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
            onClick={load}
            style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 14px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, cursor: 'pointer', fontSize: '0.83rem', color: C.muted, fontWeight: 500 }}>
            <RefreshCw size={14} />
          </Motion.button>
        </div>
      </Motion.div>

      {/* ── Content ─────────────────────────────────────────────────────────── */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 860, margin: '0 auto' }}>
          <Sk h={56} /> <Sk h={220} /> <Sk h={56} />
        </div>
      ) : error ? (
        <div style={{ padding: '16px 20px', background: C.redL, border: '1px solid var(--color-danger-light)', borderRadius: 12, color: 'var(--color-danger-text)', maxWidth: 860, margin: '0 auto' }}>
          {error}
        </div>
      ) : payslips.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '80px 24px', background: C.white, borderRadius: 16, border: `1px solid ${C.border}`, maxWidth: 560, margin: '0 auto' }}>
          <div style={{ fontSize: '3.5rem', marginBottom: 16 }}>📄</div>
          <h3 style={{ color: C.text, margin: '0 0 10px', fontSize: '1.1rem', fontWeight: 800 }}>No Payslips Available</h3>
          <p style={{ color: C.muted, fontSize: '0.87rem', margin: 0 }}>Your payslips will appear here once HR processes payroll.</p>
        </div>
      ) : (
        <Motion.div
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 }}
          style={{ background: C.white, borderRadius: 20, border: `1px solid ${C.border}`, boxShadow: '0 4px 24px rgba(0,0,0,0.07)', padding: '32px 32px 28px', maxWidth: 860, margin: '0 auto' }}
        >
          {/* Step progress (hide on success) */}
          {step < 5 && <StepProgress step={step} />}

          {/* Running selection crumb */}
          {step < 5 && <SelectionCrumb sel={sel} payslip={selectedPayslip} />}

          {/* Animated step content */}
          <AnimatePresence mode="wait">
            {step === 1 && (
              <Motion.div key="s1" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
                <StepFY fyList={fyList} fyMap={fyMap} selected={sel.fy} onSelect={fy => { update('fy', fy); update('month', null); }} />
              </Motion.div>
            )}
            {step === 2 && (
              <Motion.div key="s2" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
                <StepMonth fyPayslips={fyPayslips} selected={sel.month} onSelect={m => update('month', m)} />
              </Motion.div>
            )}
            {step === 3 && (
              <Motion.div key="s3" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
                <StepPurpose selected={sel.purpose} onSelect={p => update('purpose', p)} />
              </Motion.div>
            )}
            {step === 4 && (
              <Motion.div key="s4" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
                <StepConfirm sel={sel} payslip={selectedPayslip} downloading={sending} onDownload={handleDownload} />
              </Motion.div>
            )}
            {step === 5 && (
              <Motion.div key="s5" initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
                <SuccessScreen payslip={selectedPayslip} sel={sel} sentTo={sentTo} sentAt={sentAt} onReset={reset} />
              </Motion.div>
            )}
          </AnimatePresence>

          {/* Navigation footer (steps 1-3 only; step 4 has its own download CTA) */}
          {step >= 1 && step <= 3 && (
            <div style={{ marginTop: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 20, borderTop: `1px solid ${C.border}` }}>
              <Motion.button
                whileHover={step > 1 ? { scale: 1.03 } : {}} whileTap={step > 1 ? { scale: 0.97 } : {}}
                onClick={back} disabled={step === 1}
                style={{
                  display: 'flex', alignItems: 'center', gap: 7, padding: '10px 22px', borderRadius: 10,
                  border: `1px solid ${C.border}`, background: C.bg,
                  cursor: step === 1 ? 'not-allowed' : 'pointer',
                  color: step === 1 ? C.faint : C.text, fontWeight: 600, fontSize: '0.87rem', opacity: step === 1 ? 0.5 : 1,
                }}
              >
                <ArrowLeft size={15} /> Back
              </Motion.button>

              <div style={{ fontSize: '0.73rem', color: C.faint, fontWeight: 500 }}>
                Step {step} of 4
              </div>

              <Motion.button
                whileHover={canNext ? { scale: 1.03 } : {}} whileTap={canNext ? { scale: 0.97 } : {}}
                onClick={() => canNext && next()} disabled={!canNext}
                style={{
                  display: 'flex', alignItems: 'center', gap: 7, padding: '10px 24px', borderRadius: 10,
                  border: 'none',
                  background: canNext ? C.blue : 'var(--color-hairline)',
                  color: canNext ? '#fff' : C.faint,
                  cursor: canNext ? 'pointer' : 'not-allowed',
                  fontWeight: 700, fontSize: '0.87rem', transition: 'background 0.15s',
                  boxShadow: canNext ? '0 4px 14px rgba(59,130,246,0.28)' : 'none',
                }}
              >
                Continue <ArrowRight size={15} />
              </Motion.button>
            </div>
          )}

          {/* Back button on step 4 */}
          {step === 4 && (
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-start' }}>
              <button onClick={back}
                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 9, border: `1px solid ${C.border}`, background: C.bg, cursor: 'pointer', color: C.muted, fontWeight: 600, fontSize: '0.84rem' }}>
                <ArrowLeft size={14} /> Edit Selection
              </button>
            </div>
          )}
        </Motion.div>
      )}

      {/* History modal */}
      <AnimatePresence>
        {showHistory && <HistoryModal onClose={() => setShowHistory(false)} />}
      </AnimatePresence>

      <style>{`@keyframes sk { from { opacity: 1 } to { opacity: 0.45 } }`}</style>
    </div>
  );
}
