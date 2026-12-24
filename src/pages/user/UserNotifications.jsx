import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellOff, CheckCheck, CalendarCheck, ChevronRight, Settings as SettingsIcon } from 'lucide-react';
import api from '../../services/api';
import { useNotifications } from '../../context/NotificationContext';
import { resolveNavTarget, fmtNotificationTime, fmtNotificationFullTime } from '../../utils/notificationNav';

function Card({ children, className = '' }) {
  return <div className={`bg-white border border-[var(--color-hairline)] rounded-[13px] p-5 ${className}`}>{children}</div>;
}

function SR({ label, children, last = false }) {
  return (
    <div className={`flex justify-between items-center py-2 text-[12px] ${last ? '' : 'border-b border-[var(--color-hairline)]'}`}>
      <span className="text-[var(--color-ink-muted)]">{label}</span>
      {children}
    </div>
  );
}

// Notification type → icon + color
function typeStyle(type) {
  const map = {
    success: { bg: 'bg-emerald-50', icon: '✓', iconClass: 'text-emerald-600' },
    info:    { bg: 'bg-indigo-50',  icon: '📄', iconClass: 'text-indigo-600' },
    warning: { bg: 'bg-amber-50',   icon: '⏰', iconClass: 'text-amber-600'  },
    error:   { bg: 'bg-red-50',     icon: '⚠', iconClass: 'text-red-500'    },
    payroll: { bg: 'bg-emerald-50', icon: '💰', iconClass: 'text-emerald-600' },
    sync:    { bg: 'bg-cyan-50',    icon: '🔄', iconClass: 'text-cyan-600'   },
  };
  return map[type] || map.info;
}

const fmtTime = fmtNotificationTime;

function Sk({ h = 80 }) {
  return <div className="rounded-[13px] bg-[var(--color-hairline)] animate-pulse" style={{ height: h }} />;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function UserNotifications() {
  const navigate = useNavigate();
  const [notifs,   setNotifs]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  // This page keeps its own list (richer filtering/summary than the header
  // bell needs), but previously never told the header's NotificationContext
  // when something here was marked read — the bell badge/dropdown stayed
  // stale for up to 30s (its poll interval) after "Mark all read" here.
  // fetchNotifications is the shared context's refresh; call it after every
  // mutation so both surfaces agree immediately. (Optional-chained: the
  // context is always present in practice since NotificationProvider wraps
  // the whole app, but this page shouldn't hard-crash if that ever changes.)
  const notifCtx = useNotifications();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/notifications');
      setNotifs(data || []);
    } catch {
      setNotifs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function markRead(id) {
    try {
      await api.put(`/notifications/${id}/read`);
      setNotifs(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
      notifCtx?.fetchNotifications?.();
    } catch { /* ignore */ }
  }

  async function markAllRead() {
    const unread = notifs.filter(n => !n.read);
    await Promise.allSettled(unread.map(n => api.put(`/notifications/${n.id}/read`)));
    setNotifs(prev => prev.map(n => ({ ...n, read: true })));
    notifCtx?.fetchNotifications?.();
  }

  const unread = notifs.filter(n => !n.read);

  const summary = {
    total:   notifs.length,
    unread:  unread.length,
    payroll: notifs.filter(n => n.type === 'payroll' || n.title?.toLowerCase().includes('salary') || n.title?.toLowerCase().includes('payslip')).length,
    system:  notifs.filter(n => n.type !== 'payroll' && !n.title?.toLowerCase().includes('salary') && !n.title?.toLowerCase().includes('payslip')).length,
  };

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-[20px] font-black text-[#0f1524] tracking-[-0.7px]">Notifications</h1>
        <p className="text-[12px] text-[var(--color-ink-muted)] mt-1 font-medium">
          System alerts and payroll updates · {unread.length} unread
        </p>
      </div>

      <div className="grid grid-cols-[1fr_320px] gap-3.5 items-start max-lg:grid-cols-1">

        {/* Notification list */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <span className="text-[13px] font-bold text-[#0f1524]">All Notifications</span>
            {unread.length > 0 && (
              <button onClick={markAllRead}
                className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 transition-colors">
                <CheckCheck size={12} /> Mark all read
              </button>
            )}
          </div>

          {loading ? (
            <div className="space-y-3"><Sk h={60} /><Sk h={60} /><Sk h={60} /></div>
          ) : notifs.length === 0 ? (
            <div className="py-12 text-center">
              <BellOff size={32} className="mx-auto text-[var(--color-hairline)] mb-3" />
              <div className="text-[13px] text-[var(--color-ink-muted)]">No notifications yet.</div>
            </div>
          ) : (
            <div>
              {notifs.map((n, i) => {
                const ts      = typeStyle(n.type);
                const isUnread = !n.read;
                const target  = resolveNavTarget(n);

                async function handleClick() {
                  if (isUnread) await markRead(n.id);
                  if (target) navigate(target);
                }

                return (
                  <div
                    key={n.id || i}
                    onClick={handleClick}
                    className={`relative flex gap-3 py-3 px-2 -mx-2 rounded-[10px] border-b border-[var(--color-hairline)] last:border-0 cursor-pointer transition-all hover:bg-[#f5f6fa] group ${isUnread ? 'bg-indigo-50/40' : ''}`}
                  >
                    {isUnread && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-3/5 bg-indigo-500 rounded-r" />
                    )}
                    <div className={`w-[38px] h-[38px] rounded-[10px] ${ts.bg} flex items-center justify-center text-[17px] flex-shrink-0 mt-0.5`}>
                      {ts.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className={`text-[13px] font-semibold ${isUnread ? 'text-indigo-600' : 'text-[#0f1524]'}`}>
                        {n.title}
                      </div>
                      <div className="text-[11px] text-[var(--color-ink-muted)] mt-0.5 leading-relaxed line-clamp-2">{n.message}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <span title={fmtNotificationFullTime(n.createdAt)} className="text-[10px] text-[var(--color-ink-muted)] font-mono">{fmtTime(n.createdAt)}</span>
                        {target && (
                          <span className="text-[10px] font-semibold text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity">
                            View →
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 flex-shrink-0 pt-0.5">
                      {isUnread && <div className="w-2 h-2 rounded-full bg-indigo-500" />}
                      {target && (
                        <ChevronRight size={14} className="text-[var(--color-hairline)] group-hover:text-indigo-500 transition-colors mt-auto" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Right column */}
        <div className="flex flex-col gap-3.5">
          {/* Summary */}
          <Card>
            <div className="text-[13px] font-bold text-[#0f1524] mb-3.5">Summary</div>
            <SR label="Total notifications"><span className="font-bold text-[#0f1524]">{summary.total}</span></SR>
            <SR label="Unread"><span className="font-bold text-indigo-600">{summary.unread}</span></SR>
            <SR label="Payroll alerts"><span className="font-bold text-[#0f1524]">{summary.payroll}</span></SR>
            <SR label="System notices" last><span className="font-bold text-[#0f1524]">{summary.system}</span></SR>
          </Card>

          {/* Alert preferences — this used to be a set of toggles that lived only
              in local component state: flipping them never called the API, so
              the choice silently reset on every reload while looking saved.
              The real, persisted control is NotificationPreferenceController
              (/api/employee/notification-preferences), already wired up on the
              Settings page — link there instead of a second, fake copy. */}
          <Card>
            <div className="text-[13px] font-bold text-[#0f1524] mb-3.5">Alert Preferences</div>
            <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed mb-3">
              Choose which categories of alerts you receive from Settings → Notifications.
            </p>
            <button onClick={() => navigate('/employee/settings')}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-white text-[var(--color-ink-muted)] text-[12px] font-semibold border border-[var(--color-hairline)] rounded-[8px] hover:bg-[#f5f6fa] transition-colors">
              <SettingsIcon size={14} /> Manage Notification Preferences
            </button>
          </Card>

          {/* Quick actions */}
          <Card>
            <div className="text-[13px] font-bold text-[#0f1524] mb-3">Quick Actions</div>
            {/* This navigates to the payslip request wizard (email-delivery flow), it
                does not download anything directly — relabeled + re-iconed 2026-08-23
                so the button doesn't promise a one-click download that isn't real. */}
            <button onClick={() => navigate('/employee/payslips')}
              className="w-full flex items-center justify-center gap-2 py-2.5 mb-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[12px] font-bold rounded-[8px] transition-all shadow-[0_2px_8px_rgba(79,70,229,0.3)]">
              View Latest Payslip <ChevronRight size={14} />
            </button>
            <button onClick={() => navigate('/employee/attendance')}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-white text-[var(--color-ink-muted)] text-[12px] font-semibold border border-[var(--color-hairline)] rounded-[8px] hover:bg-[#f5f6fa] transition-colors">
              <CalendarCheck size={14} /> View Attendance
            </button>
          </Card>
        </div>
      </div>
    </div>
  );
}
