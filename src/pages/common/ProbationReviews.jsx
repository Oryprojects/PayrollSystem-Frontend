import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import { Badge, Button, C, PageHeader } from '../../components/ui-kit';
import TerminationPreviewModal from '../../components/employees/TerminationPreviewModal';
import { dayText } from '../../utils/employmentPeriods';
import { NOTE_MAX_LENGTH, wrapText } from '../../utils/textLimits';

const RATINGS = [
  ['ratingQuality', 'Job knowledge and quality of work'],
  ['ratingPunctuality', 'Punctuality and attendance'],
  ['ratingTeamwork', 'Teamwork and communication'],
];
const SCALE = ['1 - Poor', '2 - Below expectations', '3 - Meets expectations', '4 - Good', '5 - Excellent'];
const RECOMMEND = { CONFIRM: 'Confirm employment', EXTEND: 'Extend probation', TERMINATE: 'Terminate' };
const OUTCOME = { CONFIRMED: 'Confirmed', EXTENDED: 'Extended', TERMINATED: 'Terminated' };

const card = { background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: '14px 16px', marginBottom: 12 };
const fieldStyle = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`,
  fontSize: '0.88rem', fontFamily: 'inherit', background: C.white, color: C.text };
const labelStyle = { display: 'block', fontSize: '0.75rem', fontWeight: 700, color: C.text, marginBottom: 4 };
const muted = { color: C.muted, fontSize: '0.82rem' };
const heading = { fontSize: '1rem', color: C.text, margin: '22px 0 10px' };
const rowStyle = { display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' };

const recommendText = (r) => `${RECOMMEND[r.recommendation] || r.recommendation}${r.recommendation === 'EXTEND'
  ? ` by ${r.extendMonths} month${r.extendMonths === 1 ? '' : 's'}` : ''}`;

function Who({ row }) {
  return (
    <div>
      <strong style={{ color: C.text }}>{row.name}</strong>{' '}
      <span style={muted}>{row.employeeId}{row.designation ? ` · ${row.designation}` : ''}{row.department ? ` · ${row.department}` : ''}</span>
      <div style={muted}>
        {row.joinDate ? `Joined ${dayText(row.joinDate)} · ` : ''}
        {row.probationEndDate ? `Probation ends ${dayText(row.probationEndDate)}` : 'No end date recorded'}
        {row.overdue && <Badge tone="danger" style={{ marginLeft: 8 }}>Overdue</Badge>}
      </div>
    </div>
  );
}

/**
 * The ratings form. `mode` "manager" is the Reporting Manager's recommendation, which goes to HR; "hr" is HR's own form, which settles
 * the review there and then (and, to end employment, shows the e-mail first). `row` may carry an earlier form to start from.
 */
function ReviewForm({ row, mode, busy, onSave, onCancel }) {
  const byManager = mode === 'manager';
  const [form, setForm] = useState({
    ratingQuality: row.ratingQuality ? String(row.ratingQuality) : '',
    ratingPunctuality: row.ratingPunctuality ? String(row.ratingPunctuality) : '',
    ratingTeamwork: row.ratingTeamwork ? String(row.ratingTeamwork) : '',
    comments: row.comments || '', recommendation: row.recommendation || '',
    extendMonths: row.extendMonths ? String(row.extendMonths) : '1', lastWorkingDay: '',
  });
  const [previewing, setPreviewing] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const ends = !byManager && form.recommendation === 'TERMINATE';
  const ready = RATINGS.every(([key]) => form[key]) && form.comments.trim() && form.recommendation && (!ends || form.lastWorkingDay);
  const id = (key) => `${key}-${row.id}`;

  const body = () => ({
    ratingQuality: Number(form.ratingQuality), ratingPunctuality: Number(form.ratingPunctuality),
    ratingTeamwork: Number(form.ratingTeamwork), comments: form.comments.trim(), recommendation: form.recommendation,
    extendMonths: form.recommendation === 'EXTEND' ? Number(form.extendMonths) : null,
    ...(byManager ? {} : { lastWorkingDay: ends ? form.lastWorkingDay : null }),
  });
  const submit = (e) => {
    e.preventDefault();
    if (ends) setPreviewing(true);
    else onSave(body());
  };
  // Sent from the preview: only what HR actually typed goes along, so anything untouched follows Settings.
  const terminate = async ({ lastWorkingDay, ...typed }) => {
    setForm((f) => ({ ...f, lastWorkingDay }));
    const changes = Object.fromEntries(Object.entries(typed).filter(([, value]) => value !== null));
    await onSave({ ...body(), lastWorkingDay, ...changes });
    setPreviewing(false);
  };

  return (
    <>
      <form onSubmit={submit} style={{ marginTop: 12, borderTop: `1px solid ${C.border}`, paddingTop: 12 }}>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          {RATINGS.map(([key, text]) => (
            <div key={key}>
              <label style={labelStyle} htmlFor={id(key)}>{text}</label>
              <select id={id(key)} style={fieldStyle} value={form[key]} onChange={set(key)}>
                <option value="">Rate 1 to 5</option>
                {SCALE.map((s, i) => <option key={s} value={i + 1}>{s}</option>)}
              </select>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 12 }}>
          <label style={labelStyle} htmlFor={id('comments')}>
            {byManager ? 'Manager comments' : 'Comments'} (strengths and areas to improve)
          </label>
          <textarea id={id('comments')} style={{ ...fieldStyle, resize: 'vertical' }} rows={3} maxLength={NOTE_MAX_LENGTH}
            value={form.comments} onChange={set('comments')} />
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12, alignItems: 'flex-end' }}>
          <div style={{ minWidth: 220 }}>
            <label style={labelStyle} htmlFor={id('recommendation')}>{byManager ? 'Recommendation' : 'Decision'}</label>
            <select id={id('recommendation')} style={fieldStyle} value={form.recommendation} onChange={set('recommendation')}>
              <option value="">Choose one</option>
              {Object.entries(RECOMMEND).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </div>
          {form.recommendation === 'EXTEND' && (
            <div style={{ minWidth: 140 }}>
              <label style={labelStyle} htmlFor={id('extendMonths')}>Extend by</label>
              <select id={id('extendMonths')} style={fieldStyle} value={form.extendMonths} onChange={set('extendMonths')}>
                {[1, 2, 3].map((m) => <option key={m} value={m}>{m} month{m === 1 ? '' : 's'}</option>)}
              </select>
            </div>
          )}
          {ends && (
            <div>
              <label style={labelStyle} htmlFor={id('lastWorkingDay')}>Last working day</label>
              <input id={id('lastWorkingDay')} type="date" style={fieldStyle} value={form.lastWorkingDay} onChange={set('lastWorkingDay')} />
            </div>
          )}
          <Button type="submit" disabled={!ready || busy} style={{ opacity: !ready || busy ? 0.55 : 1 }}>
            {byManager ? 'Send to HR' : 'Save decision'}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
        {byManager && <div style={{ ...muted, marginTop: 6 }}>HR makes the final decision. Until then they stay on probation.</div>}
        {ends && <div style={{ ...muted, marginTop: 6 }}>You see the e-mail before it goes. Tell them in person too, with the letter.</div>}
      </form>
      {previewing && (
        <TerminationPreviewModal employeeId={row.employeeId} name={row.name} lastWorkingDay={form.lastWorkingDay}
          onConfirm={terminate} onCancel={() => setPreviewing(false)} />
      )}
    </>
  );
}

/** What was written, for HR's decision and for the history. */
function Answers({ row, label }) {
  return (
    <div style={{ marginTop: 10, fontSize: '0.85rem', color: C.text }}>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        {RATINGS.map(([key, text]) => <span key={key}>{text}: <strong>{row[key]} / 5</strong></span>)}
      </div>
      <div style={{ marginTop: 6, ...wrapText }}>{row.comments}</div>
      <div style={{ marginTop: 6 }}>{label}: <strong>{recommendText(row)}</strong></div>
    </div>
  );
}

/** HR's decision on what the manager recommended: approve it, send it back, or decide differently. */
function Approval({ row, busy, onApprove, onSendBack, onDecide }) {
  const [note, setNote] = useState('');
  const [lastDay, setLastDay] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [ownForm, setOwnForm] = useState(false);
  const ends = row.recommendation === 'TERMINATE';

  // Sent from the preview: only what HR actually typed goes along, so anything untouched follows Settings.
  const terminate = async ({ lastWorkingDay, ...typed }) => {
    setLastDay(lastWorkingDay);
    const changes = Object.fromEntries(Object.entries(typed).filter(([, value]) => value !== null));
    await onApprove({ note: note.trim(), lastWorkingDay, ...changes });
    setPreviewing(false);
  };
  const blockedApprove = busy || (ends && !lastDay);
  return (
    <div style={card}>
      <Who row={row} />
      <Answers row={row} label="Manager recommends" />
      {row.submittedBy && <div style={{ ...muted, marginTop: 4 }}>Filled in by {row.submittedBy}</div>}
      {!ownForm && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12, alignItems: 'flex-end' }}>
          {ends && (
            <div>
              <label style={labelStyle} htmlFor={`last-${row.id}`}>Last working day</label>
              <input id={`last-${row.id}`} type="date" style={fieldStyle} value={lastDay} onChange={(e) => setLastDay(e.target.value)} />
            </div>
          )}
          <div style={{ flex: 1, minWidth: 220 }}>
            <label style={labelStyle} htmlFor={`note-${row.id}`}>Note (needed to send it back)</label>
            <input id={`note-${row.id}`} style={fieldStyle} maxLength={NOTE_MAX_LENGTH} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <Button type="button" disabled={blockedApprove} style={{ opacity: blockedApprove ? 0.55 : 1 }}
            onClick={() => (ends ? setPreviewing(true) : onApprove({ note: note.trim(), lastWorkingDay: null }))}>Approve</Button>
          <Button type="button" variant="ghost" disabled={busy || !note.trim()} style={{ opacity: busy || !note.trim() ? 0.55 : 1 }}
            onClick={() => onSendBack({ note: note.trim() })}>Send back</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setOwnForm(true)}>Decide differently</Button>
        </div>
      )}
      {!ownForm && ends && <div style={{ ...muted, marginTop: 6 }}>You see the e-mail before it goes. Tell them in person too, with the letter.</div>}
      {ownForm && <ReviewForm row={row} mode="hr" busy={busy} onCancel={() => setOwnForm(false)} onSave={onDecide} />}
      {previewing && (
        <TerminationPreviewModal employeeId={row.employeeId} name={row.name} lastWorkingDay={lastDay}
          onConfirm={terminate} onCancel={() => setPreviewing(false)} />
      )}
    </div>
  );
}

export default function ProbationReviews() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/probation-reviews');
        if (!cancelled) { setData(res.data?.data || {}); setFailed(false); }
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, [tick]);

  const send = async (request) => {
    setBusy(true);
    try {
      const res = await request();
      toast.success(res.data?.message || 'Saved.');
      setOpen(null);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not save the review.');
    } finally {
      setBusy(false);
      setTick((t) => t + 1);
    }
  };

  const isManager = data?.viewer === 'MANAGER';
  const toFill = data?.toFill || [];
  const withHr = data?.withHr || [];
  const toReview = data?.toReview || [];
  const withManager = data?.withManager || [];
  const forAnotherHr = data?.forAnotherHr || [];
  const canStart = data?.canStart || [];
  const decided = data?.decided || [];
  const nothing = data && (isManager ? !toFill.length && !withHr.length : !toReview.length && !withManager.length && !forAnotherHr.length);

  return (
    <div style={{ padding: 28 }}>
      <PageHeader title="Probation Reviews"
        subtitle={isManager
          ? 'A form opens 15 days before probation ends for each of your direct reports. Rate them and recommend what should happen; HR makes the final decision, and until then they stay on probation.'
          : 'A form opens 15 days before probation ends. The Reporting Manager rates the person and recommends; HR makes the final decision, and only then does anything change.'} />
      {failed && <div role="alert" style={{ ...card, color: C.text }}>Could not load the reviews. Please try again.</div>}
      {!data && !failed && <div style={muted}>Loading...</div>}
      {nothing && <div style={{ ...card, ...muted }}>No probation review needs anything right now.</div>}

      {/* the Reporting Manager */}
      {toFill.length > 0 && <h2 style={heading}>For you to fill in ({toFill.length})</h2>}
      {toFill.map((row) => (
        <div key={row.id} style={card}>
          <div style={rowStyle}>
            <Who row={row} />
            {open !== row.id && <Button type="button" onClick={() => setOpen(row.id)}>Fill in review</Button>}
          </div>
          {row.hrNote && <div style={{ ...muted, marginTop: 8, ...wrapText }}>HR sent this back: {row.hrNote}</div>}
          {open === row.id && (
            <ReviewForm row={row} mode="manager" busy={busy} onCancel={() => setOpen(null)}
              onSave={(body) => send(() => api.put(`/probation-reviews/${row.id}/evaluation`, body))} />
          )}
        </div>
      ))}
      {withHr.length > 0 && <h2 style={heading}>With HR for the decision ({withHr.length})</h2>}
      {withHr.map((row) => (
        <div key={row.id} style={card}>
          <div style={rowStyle}>
            <Who row={row} />
            <span style={muted}>Waiting for HR</span>
          </div>
          {row.recommendation
            ? <Answers row={row} label="You recommended" />
            : <div style={{ ...muted, marginTop: 6 }}>No form from you is needed: HR fills this one in and decides.</div>}
        </div>
      ))}

      {/* HR */}
      {toReview.length > 0 && <h2 style={heading}>Waiting for your decision ({toReview.length})</h2>}
      {toReview.map((row) => (row.recommendation ? (
        <Approval key={row.id} row={row} busy={busy}
          onApprove={(body) => send(() => api.post(`/probation-reviews/${row.id}/approve`, body))}
          onSendBack={(body) => send(() => api.post(`/probation-reviews/${row.id}/send-back`, body))}
          onDecide={(body) => send(() => api.post(`/probation-reviews/${row.id}/decision`, body))} />
      ) : (
        <div key={row.id} style={card}>
          <div style={rowStyle}>
            <Who row={row} />
            {open !== row.id && <Button type="button" onClick={() => setOpen(row.id)}>Review</Button>}
          </div>
          <div style={{ ...muted, marginTop: 6 }}>No Manager login is named above them, so you fill this in and decide.</div>
          {open === row.id && (
            <ReviewForm row={row} mode="hr" busy={busy} onCancel={() => setOpen(null)}
              onSave={(body) => send(() => api.post(`/probation-reviews/${row.id}/decision`, body))} />
          )}
        </div>
      )))}

      {withManager.length > 0 && <h2 style={heading}>With their manager ({withManager.length})</h2>}
      {withManager.map((row) => (
        <div key={row.id} style={card}>
          <div style={rowStyle}>
            <Who row={row} />
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={muted}>With {row.reportingManager || 'their manager'}</span>
              {open !== row.id && <Button type="button" variant="ghost" onClick={() => setOpen(row.id)}>Fill in myself</Button>}
            </div>
          </div>
          {row.hrNote && <div style={{ ...muted, marginTop: 8, ...wrapText }}>Sent back: {row.hrNote}</div>}
          {open === row.id && (
            <ReviewForm row={row} mode="hr" busy={busy} onCancel={() => setOpen(null)}
              onSave={(body) => send(() => api.post(`/probation-reviews/${row.id}/decision`, body))} />
          )}
        </div>
      ))}

      {forAnotherHr.map((row) => (
        <div key={row.id} style={{ ...card, ...rowStyle }}>
          <Who row={row} />
          <span style={muted}>Your own review: another HR login does it.</span>
        </div>
      ))}

      {canStart.length > 0 && (
        <details style={card}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, color: C.text }}>On probation, no review open yet ({canStart.length})</summary>
          {canStart.map((row) => (
            <div key={row.employeeId} style={{ ...rowStyle, borderTop: `1px solid ${C.border}`, padding: '10px 0', marginTop: 8 }}>
              <Who row={row} />
              <Button type="button" variant="ghost" disabled={busy}
                onClick={() => send(() => api.post(`/probation-reviews/open/${row.employeeId}`))}>Start review now</Button>
            </div>
          ))}
        </details>
      )}

      {decided.length > 0 && (
        <details style={card}>
          <summary style={{ cursor: 'pointer', fontWeight: 700, color: C.text }}>Decided in the last 90 days ({decided.length})</summary>
          {decided.map((row) => (
            <div key={row.id} style={{ borderTop: `1px solid ${C.border}`, padding: '10px 0', marginTop: 8 }}>
              <Who row={row} />
              <Answers row={row} label="Decision" />
              <div style={{ ...muted, marginTop: 4, ...wrapText }}>
                {OUTCOME[row.status] || row.status} by {row.decidedBy}
                {row.lastWorkingDay ? ` · last working day ${dayText(row.lastWorkingDay)}` : ''}{row.hrNote ? ` · ${row.hrNote}` : ''}
              </div>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
