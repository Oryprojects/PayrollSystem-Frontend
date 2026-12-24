import { useEffect, useId, useState } from 'react';
import NoteField from '../../components/common/NoteField';
import { TICKET_MAX_LENGTH, TICKET_SUBJECT_MAX_LENGTH } from '../../utils/textLimits';
import { TICKET_CATEGORIES, categoryOf } from '../../utils/ticketCategories';

const fieldStyle = {
  width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, fontSize: '0.9rem',
  border: '1px solid var(--color-hairline)', background: '#fff', color: 'var(--color-ink)', fontFamily: 'inherit',
};
const labelStyle = { display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: 6, color: 'var(--color-ink)' };
const errorStyle = { margin: '5px 0 0', fontSize: '0.76rem', color: 'var(--color-danger, #b91c1c)', fontWeight: 600 };

/**
 * The "Create Support Ticket" popup. Category comes first, because it decides which team receives the ticket and what to say; the
 * card under it names that team and what belongs in the category, and the description's hint changes with it. Nothing is sent
 * until a category, a subject and a description are filled in: a first try shows what is missing beside each field and moves to
 * the first one. Escape and Cancel close it; clicking outside does not, so a half-written description is not lost to a stray click.
 */
export default function CreateTicketDialog({ submitting = false, onSubmit, onClose }) {
  const [form, setForm] = useState({ category: '', subject: '', message: '' });
  const [tried, setTried] = useState(false);
  const base = useId();
  const id = (name) => `${base}-${name}`;

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !submitting) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [submitting, onClose]);

  const chosen = categoryOf(form.category);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const errors = {
    category: !form.category ? 'Choose what this is about.' : null,
    subject: !form.subject.trim() ? 'Add a short subject.' : null,
    message: !form.message.trim() ? 'Describe the issue so the team can help.' : null,
  };

  const submit = (e) => {
    e.preventDefault();
    if (submitting) return;
    setTried(true);
    const first = ['category', 'subject', 'message'].find((k) => errors[k]);
    if (first) { document.getElementById(id(first))?.focus(); return; }
    onSubmit({ subject: form.subject.trim(), category: form.category, message: form.message.trim() });
  };

  const showError = (key) => (tried && errors[key] ? <p id={id(`${key}-error`)} role="alert" style={errorStyle}>{errors[key]}</p> : null);
  const invalid = (key) => Boolean(tried && errors[key]);
  const border = (key) => (invalid(key) ? { borderColor: 'var(--color-danger, #b91c1c)' } : null);

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-labelledby={id('title')} aria-describedby={id('intro')}
        style={{ background: '#fff', borderRadius: 18, width: '100%', maxWidth: 520, maxHeight: '92vh', overflowY: 'auto',
                 boxShadow: '0 25px 60px rgba(0,0,0,0.28)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '24px 28px 0' }}>
          <div>
            <h3 id={id('title')} style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--color-ink)' }}>Create Support Ticket</h3>
            <p id={id('intro')} style={{ margin: '6px 0 0', fontSize: '0.84rem', lineHeight: 1.5, color: 'var(--color-ink-muted)' }}>
              Pick what it is about first, and the right team will see it.
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={submitting} aria-label="Close"
            style={{ border: 'none', background: 'var(--color-surface-sunken, #f1f5f9)', width: 32, height: 32, borderRadius: 999,
                     fontSize: '1.15rem', lineHeight: 1, cursor: submitting ? 'not-allowed' : 'pointer', color: 'var(--color-ink-muted)', flexShrink: 0 }}>
            ×
          </button>
        </div>

        <form onSubmit={submit} noValidate style={{ padding: '20px 28px 24px' }}>
          {/* 1. Category: decides the team and the hints below */}
          <div style={{ marginBottom: 12 }}>
            <label htmlFor={id('category')} style={labelStyle}>Category <span aria-hidden="true" style={{ color: 'var(--color-danger, #b91c1c)' }}>*</span></label>
            <select id={id('category')} value={form.category} autoFocus required aria-invalid={invalid('category')}
              aria-describedby={invalid('category') ? id('category-error') : id('routing')}
              onChange={(e) => set('category')(e.target.value)} style={{ ...fieldStyle, ...border('category') }}>
              <option value="">Choose a category…</option>
              {TICKET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
            {showError('category')}
          </div>

          <div id={id('routing')} data-testid="ticket-routing" aria-live="polite"
            style={{
              display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 10, marginBottom: 16,
              background: chosen ? chosen.tone.bg : 'var(--color-surface-sunken, #f8fafc)',
              border: `1px solid ${chosen ? chosen.tone.border : 'var(--color-hairline)'}`,
              color: chosen ? chosen.tone.text : 'var(--color-ink-muted)', fontSize: '0.8rem', lineHeight: 1.5,
            }}>
            <span aria-hidden="true" style={{ fontSize: '1.1rem', lineHeight: 1.2 }}>{chosen ? chosen.icon : '❔'}</span>
            <span>
              {chosen ? (
                <>
                  <strong>Goes to the {chosen.team} team.</strong> {chosen.about}
                </>
              ) : 'Choose a category to see which team receives your ticket.'}
            </span>
          </div>

          {/* 2. Subject */}
          <div style={{ marginBottom: 14 }}>
            <label htmlFor={id('subject')} style={labelStyle}>Subject <span aria-hidden="true" style={{ color: 'var(--color-danger, #b91c1c)' }}>*</span></label>
            <input id={id('subject')} type="text" value={form.subject} maxLength={TICKET_SUBJECT_MAX_LENGTH}
              placeholder={chosen ? chosen.subjectExample : 'A short line that sums it up'}
              aria-invalid={invalid('subject')} aria-describedby={invalid('subject') ? id('subject-error') : undefined}
              onChange={(e) => set('subject')(e.target.value)} style={{ ...fieldStyle, ...border('subject') }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div>{showError('subject')}</div>
              <div data-testid="subject-counter" style={{ marginTop: 4, fontSize: '0.72rem', color: 'var(--color-ink-muted)' }}>
                {form.subject.length} / {TICKET_SUBJECT_MAX_LENGTH}
              </div>
            </div>
          </div>

          {/* 3. Description */}
          <div style={{ marginBottom: 16 }}>
            <label htmlFor={id('message')} style={labelStyle}>Describe the issue <span aria-hidden="true" style={{ color: 'var(--color-danger, #b91c1c)' }}>*</span></label>
            <NoteField id={id('message')} rows={5} value={form.message} maxLength={TICKET_MAX_LENGTH} aria-label="Describe the issue"
              onChange={set('message')} placeholder={chosen ? chosen.example : 'What happened, and what did you expect?'}
              style={{ ...fieldStyle, resize: 'vertical', minHeight: 110, ...border('message') }} />
            {showError('message')}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--color-ink-muted)' }}>You can follow the replies under My Tickets.</span>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={onClose} disabled={submitting}
                style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid var(--color-hairline)', background: '#fff', fontWeight: 600, fontSize: '0.85rem', cursor: submitting ? 'not-allowed' : 'pointer', color: 'var(--color-ink)' }}>
                Cancel
              </button>
              <button type="submit" disabled={submitting}
                style={{ padding: '10px 22px', borderRadius: 10, border: 'none', background: 'var(--color-primary)', color: '#fff', fontWeight: 700, fontSize: '0.85rem', cursor: submitting ? 'wait' : 'pointer' }}>
                {submitting ? 'Submitting…' : 'Submit ticket'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
