import { wrapText, TICKET_MAX_LENGTH } from '../../utils/textLimits';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { motion as Motion } from 'framer-motion';
import { LifeBuoy } from 'lucide-react';
import api from '../../services/api';
import { toast } from 'sonner';
import { formatDateTimeIST } from '../../utils/dateTime';
import { lastActivityText as lastActivity } from '../../utils/ticketTimes';

const C = {
  primary: 'var(--color-primary)', primaryL: 'var(--color-primary-light)',
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amber: 'var(--color-brand-amber-deep)', amberL: 'var(--color-warning-light)',
  text: 'var(--color-ink)', muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
  sunken: 'var(--color-surface-sunken)',
};

const STATUS_TABS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'all'];
const STATUS_COLORS = {
  OPEN: { bg: C.primaryL, text: C.primary },
  IN_PROGRESS: { bg: C.amberL, text: 'var(--color-warning-text)' },
  RESOLVED: { bg: C.greenL, text: C.green },
  CLOSED: { bg: C.sunken, text: C.muted },
};
const PRIORITY_COLORS = {
  HIGH: { bg: C.redL, text: C.red },
  NORMAL: { bg: C.sunken, text: C.muted },
  LOW: { bg: C.sunken, text: C.muted },
};
const STATUS_OPTIONS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];

const CATEGORY_COLORS = {
  ATTENDANCE: { bg: '#e0f2fe', text: '#0369a1', border: '#bae6fd', label: 'Attendance' },
  PAYROLL:    { bg: '#dcfce7', text: '#15803d', border: '#bbf7d0', label: 'Payroll' },
  PROFILE:    { bg: '#f3e8ff', text: '#7e22ce', border: '#e9d5ff', label: 'Profile' },
  TECHNICAL:  { bg: '#fef3c7', text: '#b45309', border: '#fde68a', label: 'Technical' },
  GENERAL:    { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1', label: 'General' },
};

const HR_CATEGORY_TABS = ['all', 'ATTENDANCE'];
const ADMIN_CATEGORY_TABS = ['all', 'PAYROLL', 'PROFILE', 'TECHNICAL', 'GENERAL'];

const fmtDate = (d) => formatDateTimeIST(d) || '—';   // IST with the zone written out, never the device zone (HR-TAX-001)

// "Thanusree Challagundla (EMP-2024-004)": the name beside the ID, so the person who raised the ticket can be checked at a glance (BUG-03).
const who = (name, id) => (name ? `${name} (${id})` : id);

// The ticket's own time is when it was RAISED; a later message moves updatedAt. lastActivity (utils/ticketTimes) shows both, or a
// fresh reply on an old ticket looks like it arrived on the day the ticket was opened (BUG-04).
const label = (s) => s ? s.replace('_', ' ') : '';
const REFRESH_MS = 10 * 1000;   // how often an open queue and thread look for new messages

export default function SupportTicketQueue() {
  const { user } = useAuth();
  const location = useLocation();
  const isAdmin = (user?.role || '').toLowerCase() === 'admin' || location.pathname.startsWith('/admin');
  const basePath = isAdmin ? '/admin/support-tickets' : '/hr/support-tickets';

  const categoryTabs = useMemo(() => isAdmin ? ADMIN_CATEGORY_TABS : HR_CATEGORY_TABS, [isAdmin]);

  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [active, setActive] = useState(null); // full thread (with messages)
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);

  // Only the newest request may answer: a slow background refresh must not undo what was loaded after it.
  const listRequest = useRef(0);
  const threadRequest = useRef(0);

  // `silent` is the background refresh: no "Loading…" flash, and a failure keeps what is on screen.
  const load = useCallback(async ({ silent = false } = {}) => {
    const mine = ++listRequest.current;
    if (!silent) setLoading(true);
    try {
      const params = { status: statusFilter };
      if (categoryFilter && categoryFilter !== 'all') {
        params.category = categoryFilter;
      }
      const { data } = await api.get(basePath, { params });
      if (mine === listRequest.current) setTickets(Array.isArray(data?.data) ? data.data : []);
    } catch {
      if (mine === listRequest.current && !silent) setTickets([]);
    } finally {
      if (mine === listRequest.current) setLoading(false);
    }
  }, [statusFilter, categoryFilter, basePath]);

  useEffect(() => { load(); }, [load]);

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const ticketParam = searchParams.get('ticket');

  const openTicket = useCallback(async (id) => {
    threadRequest.current += 1;
    try {
      const { data } = await api.get(`${basePath}/${id}`);
      const loaded = data?.data || null;
      setActive(loaded);
      setReplyText('');
      if (loaded) {
        setTickets((prev) => prev.map((t) => (String(t.id) === String(id) ? { ...t, unreadCount: 0 } : t)));
        window.dispatchEvent(new CustomEvent('notifications-updated'));
      }
    } catch {
      toast.error('Could not load this ticket.');
    }
  }, [basePath]);

  // Brings new messages into the thread that is open. It never reopens a closed one and never touches a half-typed reply.
  const refreshThread = useCallback(async (id) => {
    const mine = ++threadRequest.current;
    try {
      const { data } = await api.get(`${basePath}/${id}`);
      const fresh = data?.data;
      if (mine !== threadRequest.current || !fresh) return;
      setActive((prev) => (prev && prev.id === fresh.id ? fresh : prev));
      setTickets((prev) => prev.map((t) => (String(t.id) === String(id) && t.unreadCount > 0 ? { ...t, unreadCount: 0 } : t)));
      window.dispatchEvent(new CustomEvent('notifications-updated'));
    } catch { /* the next refresh tries again */ }
  }, [basePath]);

  // An employee's new message has to show without anyone reloading the page (BUG-04 / BUG-05): refresh on a timer, when
  // the person comes back to the window, and when something else in the app says a ticket changed.
  useEffect(() => {
    const refresh = () => {
      load({ silent: true });
      if (active?.id) refreshThread(active.id);
    };
    const refreshIfSeen = () => { if (document.visibilityState !== 'hidden') refresh(); };
    const handleStorage = (e) => {
      if (e.key === 'ofps_ticket_updated') refresh();
    };
    const timer = setInterval(refreshIfSeen, REFRESH_MS);
    window.addEventListener('focus', refreshIfSeen);
    window.addEventListener('ticket-updated', refresh);
    window.addEventListener('storage', handleStorage);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refreshIfSeen);
      window.removeEventListener('ticket-updated', refresh);
      window.removeEventListener('storage', handleStorage);
    };
  }, [load, active?.id, refreshThread]);

  // location.key: a second click on the same ticket's notification opens it again after it was closed.
  useEffect(() => {
    if (ticketParam) {
      openTicket(ticketParam);
    }
  }, [ticketParam, location.key, openTicket]);

  const sendReply = async () => {
    if (!replyText.trim() || !active) return;
    setReplying(true);
    try {
      await api.post(`${basePath}/${active.id}/reply`, { message: replyText.trim() });
      setReplyText('');
      await openTicket(active.id);
      load();
      window.dispatchEvent(new CustomEvent('ticket-updated'));
      localStorage.setItem('ofps_ticket_updated', Date.now().toString());
      toast.success('Reply sent.');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not send your reply.');
    } finally {
      setReplying(false);
    }
  };

  const changeStatus = async (newStatus) => {
    if (!active || newStatus === active.status) return;
    setStatusBusy(true);
    try {
      const { data } = await api.put(`${basePath}/${active.id}/status`, { status: newStatus });
      threadRequest.current += 1;            // a refresh already on its way still carries the old status
      setActive((prev) => ({ ...prev, ...(data?.data || {}), messages: prev.messages }));
      load();
      window.dispatchEvent(new CustomEvent('ticket-updated'));
      localStorage.setItem('ofps_ticket_updated', Date.now().toString());
      toast.success(`Ticket marked ${label(newStatus).toLowerCase()}.`);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not update the status.');
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ marginBottom: 20 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>Support Ticket Triage</h1>
          <span style={{
            fontSize: '0.72rem', fontWeight: 700, padding: '3px 10px', borderRadius: 12,
            background: isAdmin ? '#fef3c7' : '#e0f2fe',
            color: isAdmin ? '#b45309' : '#0369a1',
            border: `1px solid ${isAdmin ? '#fde68a' : '#bae6fd'}`,
          }}>
            {isAdmin ? 'Admin Helpdesk' : 'HR Helpdesk'}
          </span>
        </div>
        <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>
          {isAdmin
            ? 'Review and resolve employee tickets for Payroll, Profile, Technical IT, and General inquiries.'
            : 'Review and resolve employee tickets for Attendance inquiries.'}
        </p>
      </Motion.div>

      {/* Filter controls: Status & Category */}
      <div style={{
        background: C.white, border: `1px solid ${C.border}`, borderRadius: 14,
        padding: '14px 18px', marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 12,
      }}>
        {/* Status Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: C.muted, minWidth: 68, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</span>
          {STATUS_TABS.map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              style={{
                padding: '6px 14px', borderRadius: 20, border: '1px solid',
                borderColor: statusFilter === s ? C.text : C.border,
                background: statusFilter === s ? C.text : C.white,
                color: statusFilter === s ? '#fff' : C.muted,
                fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
              }}>
              {s === 'all' ? 'All' : label(s.charAt(0) + s.slice(1).toLowerCase())}
            </button>
          ))}
        </div>

        {/* Category Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: C.muted, minWidth: 68, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Category</span>
          {categoryTabs.map((catKey) => {
            const isSelected = categoryFilter === catKey;
            const catStyle = CATEGORY_COLORS[catKey];
            return (
              <button key={catKey} onClick={() => setCategoryFilter(catKey)}
                style={{
                  padding: '5px 14px', borderRadius: 20, border: '1px solid',
                  borderColor: isSelected ? (catStyle?.border || C.text) : C.border,
                  background: isSelected ? (catStyle?.bg || C.text) : C.white,
                  color: isSelected ? (catStyle?.text || '#fff') : C.muted,
                  fontSize: '0.8rem', fontWeight: isSelected ? 700 : 500, cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}>
                {catKey === 'all' ? 'All Categories' : (catStyle?.label || catKey)}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div style={{ color: C.muted, padding: '24px 0' }}>Loading…</div>
      ) : tickets.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '72px 24px', background: C.white, borderRadius: 16, border: `1px solid ${C.border}` }}>
          <LifeBuoy size={40} style={{ color: 'var(--color-hairline)', marginBottom: 16 }} />
          <h3 style={{ color: C.text, margin: '0 0 8px' }}>No tickets in this view</h3>
          <p style={{ margin: 0, color: C.muted, fontSize: '0.85rem' }}>
            {categoryFilter !== 'all'
              ? `No ${CATEGORY_COLORS[categoryFilter]?.label || categoryFilter} tickets match the current status.`
              : 'There are no support tickets matching the current filter.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {tickets.map((t) => {
            const c = STATUS_COLORS[t.status] || STATUS_COLORS.OPEN;
            const p = PRIORITY_COLORS[t.priority] || PRIORITY_COLORS.NORMAL;
            const cat = CATEGORY_COLORS[t.category] || CATEGORY_COLORS.GENERAL;
            const unread = Number(t.unreadCount) || 0;
            return (
              <div key={t.id} onClick={() => openTicket(t.id)}
                style={{
                  background: C.white, border: unread > 0 ? `1.5px solid ${C.red}` : `1px solid ${C.border}`, borderRadius: 12,
                  padding: '14px 18px', cursor: 'pointer', display: 'flex',
                  justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{
                      fontSize: '0.72rem', fontWeight: 700, color: C.muted,
                      background: C.sunken, padding: '2px 7px', borderRadius: 6, fontFamily: 'monospace',
                    }}>
                      #{t.id}
                    </span>
                    <span style={{ fontWeight: 600, color: C.text }}>
                      {t.subject}
                    </span>
                    <span style={{
                      background: cat.bg, color: cat.text, border: `1px solid ${cat.border}`,
                      padding: '2px 8px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 700,
                    }}>
                      {cat.label || t.category}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: C.faint, marginTop: 4 }}>
                    Employee: <strong>{who(t.employeeName, t.employeeId)}</strong> · Raised {fmtDate(t.createdAt)}{lastActivity(t)}{t.assignedTo ? ` · Assigned to ${t.assignedTo}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {unread > 0 && (
                    <span
                      data-testid={`ticket-unread-${t.id}`}
                      title={`${unread} unread message${unread === 1 ? '' : 's'} — click to open chat`}
                      style={{
                        background: C.red, color: '#fff', padding: '4px 10px', borderRadius: 20,
                        fontSize: '0.72rem', fontWeight: 700, minWidth: 24, textAlign: 'center',
                      }}>
                      {unread} new
                    </span>
                  )}
                  {t.priority && t.priority !== 'NORMAL' && (
                    <span style={{ background: p.bg, color: p.text, padding: '4px 10px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700 }}>
                      {t.priority}
                    </span>
                  )}
                  <span style={{ background: c.bg, color: c.text, padding: '4px 12px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700 }}>
                    {label(t.status)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {active && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex',
                      alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 560,
                        maxHeight: '85vh', overflowY: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.25)',
                        display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                  <span style={{
                    fontSize: '0.72rem', fontWeight: 700, color: C.muted,
                    background: C.sunken, padding: '2px 7px', borderRadius: 6, fontFamily: 'monospace',
                  }}>
                    #{active.id}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{active.subject}</h3>
                  {active.category && (
                    <span style={{
                      background: (CATEGORY_COLORS[active.category] || CATEGORY_COLORS.GENERAL).bg,
                      color: (CATEGORY_COLORS[active.category] || CATEGORY_COLORS.GENERAL).text,
                      border: `1px solid ${(CATEGORY_COLORS[active.category] || CATEGORY_COLORS.GENERAL).border}`,
                      padding: '2px 8px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 700,
                    }}>
                      {(CATEGORY_COLORS[active.category] || CATEGORY_COLORS.GENERAL).label || active.category}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: C.faint }}>
                  Employee: <strong>{who(active.employeeName, active.employeeId)}</strong> · Raised {fmtDate(active.createdAt)}{lastActivity(active)}{active.priority && active.priority !== 'NORMAL' ? ` · ${active.priority} priority` : ''}
                </div>
              </div>
              <button onClick={() => setActive(null)}
                style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.2rem', color: C.muted }}>×</button>
            </div>

            {/* Status control — independent of replying */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
              {STATUS_OPTIONS.map((s) => {
                const isCurrent = active.status === s;
                const c = STATUS_COLORS[s];
                return (
                  <button key={s} onClick={() => changeStatus(s)} disabled={statusBusy || isCurrent}
                    style={{
                      padding: '5px 12px', borderRadius: 20, border: `1px solid ${isCurrent ? 'transparent' : C.border}`,
                      background: isCurrent ? c.bg : '#fff', color: isCurrent ? c.text : C.muted,
                      fontSize: '0.72rem', fontWeight: 700, cursor: (statusBusy || isCurrent) ? 'default' : 'pointer',
                      opacity: statusBusy && !isCurrent ? 0.6 : 1,
                    }}>
                    {label(s)}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              {(active.messages || []).map((m) => (
                <div key={m.id} style={{
                  alignSelf: m.senderType === 'STAFF' ? 'flex-end' : 'flex-start',
                  maxWidth: '82%', background: m.senderType === 'STAFF' ? C.primaryL : C.sunken,
                  borderRadius: 12, padding: '10px 14px',
                }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: C.muted, marginBottom: 3 }}>
                    {m.senderType === 'STAFF' ? `${m.senderName} (you)` : who(active.employeeName, active.employeeId)} · {fmtDate(m.createdAt)}
                  </div>
                  <div style={{ fontSize: '0.87rem', color: C.text, ...wrapText }}>{m.message}</div>
                </div>
              ))}
              {(active.messages || []).length === 0 && (
                <div style={{ color: C.muted, fontSize: '0.85rem' }}>No messages yet.</div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
              <input type="text" value={replyText} maxLength={TICKET_MAX_LENGTH} placeholder="Type a reply…"
                onChange={(e) => setReplyText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') sendReply(); }}
                style={{ flex: 1, padding: '9px 12px', borderRadius: 8, border: `1px solid ${C.border}`, fontSize: '0.87rem' }} />
              <button onClick={sendReply} disabled={replying || !replyText.trim()}
                style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: C.primary, color: '#fff',
                         fontWeight: 700, fontSize: '0.83rem', cursor: (replying || !replyText.trim()) ? 'not-allowed' : 'pointer',
                         opacity: (replying || !replyText.trim()) ? 0.6 : 1 }}>
                {replying ? 'Sending…' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
