import NoteField from '../../components/common/NoteField';
import { wrapText } from '../../utils/textLimits';
import React, { useState, useEffect, useCallback } from 'react';
import { motion as Motion } from 'framer-motion';
import { toast } from 'sonner';
import api from '../../services/api';
import { C, fonts, Badge } from '../../components/ui-kit';
import {
    CheckCircle2,
    AlertTriangle, ArrowRight, BadgeCheck, ClipboardCheck, Eye, History, Inbox, LayoutGrid,
    RefreshCw, User, UserCheck, XCircle,
} from 'lucide-react';
import { formatDateTimeIST } from '../../utils/dateTime';

const DISP = fonts.display;
const MONO = fonts.mono;

// ── formatters ────────────────────────────────────────────────────────────────
// IST with the zone written out; never the device's own zone (HR-APR-001).
const fmtDT = (d) => formatDateTimeIST(d) || '—';

// ── shared style atoms ────────────────────────────────────────────────────────
const LABEL = { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.faint };
const VALUE = { fontFamily: DISP, fontWeight: 700, color: C.text, letterSpacing: '-0.02em' };

const cardSx = {
    display: 'flex', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap',
    background: C.white, border: `1px solid ${C.border}`, borderRadius: 16,
    padding: '18px 20px', marginBottom: 12,
    boxShadow: '0 1px 2px rgba(11,27,51,0.04), 0 12px 30px -22px rgba(27,111,194,0.25)',
};

const STATUS_TONE = {
    pending: 'warning', approved: 'success', rejected: 'danger',
    active: 'info', processed: 'info', draft: 'neutral',
};
const statusPill = (s) => (
    <Badge tone={STATUS_TONE[(s || '').toLowerCase()] || 'neutral'} style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        {s}
    </Badge>
);

const TypeChip = ({ Icon, label, bg, color }) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 10px', borderRadius: 99, background: bg, color, fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
        <Icon size={11} /> {label}
    </span>
);

const approveBtnSx = (disabled) => ({
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
    padding: '8px 16px', borderRadius: 10, border: 'none', background: C.green, color: '#fff',
    fontWeight: 700, fontSize: '0.82rem', cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1, fontFamily: 'inherit',
});
const rejectBtnSx = (disabled) => ({
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
    padding: '8px 16px', borderRadius: 10, border: `1px solid ${C.red}`, background: C.redL, color: C.red,
    fontWeight: 700, fontSize: '0.82rem', cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1, fontFamily: 'inherit',
});

const empRowSx = { display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.84rem', color: C.textMid, marginTop: 4 };
const reasonSx = { fontSize: '0.82rem', color: C.muted, fontStyle: 'italic', margin: '10px 0 0' };
const reviewNoteSx = { display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: C.faint, margin: '10px 0 0' };

const StatBox = ({ label, value }) => (
    <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 14px', minWidth: 120 }}>
        <div style={{ fontSize: '0.7rem', color: C.faint, fontWeight: 600 }}>{label}</div>
        <div style={{ fontFamily: MONO, fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: C.text, fontSize: '0.95rem', marginTop: 2 }}>{value}</div>
    </div>
);

// ── Decision Modal ────────────────────────────────────────────────────────────
// One modal for both verbs. Approving used to fire straight off the button with no
// chance to say anything, so the "why" behind an approval was never captured — only
// rejections carried a note. Both are now recorded permanently in approval_history.
//
// The note is REQUIRED to reject (the backend rejects a blank one with 400) and optional
// to approve — forcing a justification for the expected outcome just trains people to
// type "ok".
const DecisionModal = ({ item, type, action, onConfirm, onCancel, loading }) => {
    const [reason, setReason] = useState('');
    const isReject = action === 'reject';
    const accent   = isReject ? C.red : C.green;
    const accentBg = isReject ? C.redL : C.greenL;
    const missingReason = isReject && !reason.trim();

    const subject =
        type !== 'profile' ? ''
      : item.bank ? `bank details change for ${item.employeeName} (${item.parts.map(p => p.fieldDisplayName || p.fieldName).join(', ')})`
      : `${item.fieldDisplayName || item.fieldName} update for ${item.employeeName}`;

    return (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(11,27,51,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(2px)' }}>
            <Motion.div initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                style={{ background: C.white, borderRadius: 18, padding: 28, maxWidth: 440, width: '90%', boxShadow: '0 30px 70px rgba(11,27,51,0.3)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                    <span style={{ display: 'inline-flex', width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', background: accentBg, color: accent }}>
                        {isReject ? <XCircle size={20} /> : <CheckCircle2 size={20} />}
                    </span>
                    <h3 style={{ ...VALUE, fontSize: '1.1rem', margin: 0 }}>
                        {isReject ? 'Reject Request' : 'Approve Request'}
                    </h3>
                </div>
                <p style={{ color: C.textMid, fontSize: '0.88rem', lineHeight: 1.55, margin: '0 0 14px' }}>
                    {isReject ? 'Rejecting' : 'Approving'}: {subject}
                </p>
                {!isReject && item.sharedWith?.length > 0 && (
                    <div style={{ marginBottom: 14 }}><SharedAccountWarning people={item.sharedWith} /></div>
                )}
                <label htmlFor="decision-reason" style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: C.textMid, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                    {isReject ? 'Reason for rejection' : 'Note (optional)'}
                    {isReject && <span style={{ color: C.red }}> *</span>}
                </label>
                <NoteField
                    id="decision-reason"
                    autoFocus
                    placeholder={isReject
                        ? 'Why is this being rejected? The employee will see this.'
                        : 'Anything worth recording about this approval…'}
                    value={reason}
                    onChange={setReason}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 10, border: `1px solid ${missingReason ? C.red : C.border}`, background: C.bg, fontSize: '0.86rem', color: C.text, fontFamily: 'inherit', outline: 'none', resize: 'vertical' }}
                />
                <p style={{ fontSize: '0.72rem', color: missingReason ? C.red : C.faint, margin: '6px 0 0' }}>
                    {missingReason
                        ? 'A reason is required to reject.'
                        : 'Saved to the approval history against your name.'}
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
                    <button onClick={onCancel} disabled={loading}
                        style={{ padding: '10px 20px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.textMid, fontWeight: 600, fontSize: '0.86rem', cursor: loading ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
                        Cancel
                    </button>
                    <button onClick={() => onConfirm(reason.trim())} disabled={loading || missingReason}
                        style={{ padding: '10px 20px', borderRadius: 10, border: 'none', background: accent, color: '#fff', fontWeight: 700, fontSize: '0.86rem', cursor: (loading || missingReason) ? 'not-allowed' : 'pointer', opacity: (loading || missingReason) ? 0.55 : 1, fontFamily: 'inherit' }}>
                        {loading
                            ? (isReject ? 'Rejecting…' : 'Approving…')
                            : (isReject ? 'Confirm Reject' : 'Confirm Approve')}
                    </button>
                </div>
            </Motion.div>
        </div>
    );
};

// ── Bank changes ──────────────────────────────────────────────────────────────
// Bank name, account number and IFSC are stored as one request per field but are ONE change: the server approves or rejects
// the waiting ones together, so they are shown as one card.
const BANK_FIELDS = ['bankName', 'bankAccountNumber', 'ifscCode'];
const isBankField = (name) => BANK_FIELDS.some(f => f.toLowerCase() === String(name || '').toLowerCase());

/** One entry per waiting request, except a person's bank fields, which become one entry with `parts`. */
function asDecisions(pending) {
    const out = [];
    const bankByEmployee = new Map();
    for (const row of pending) {
        if (!isBankField(row.fieldName)) { out.push(row); continue; }
        let entry = bankByEmployee.get(row.employeeId);
        if (!entry) {
            entry = { ...row, bank: true, parts: [] };
            bankByEmployee.set(row.employeeId, entry);
            out.push(entry);
        }
        // Rows come newest first; an older one for the same field is overtaken and not applied.
        if (!entry.parts.some(p => p.fieldName === row.fieldName)) entry.parts.push(row);
    }
    for (const entry of bankByEmployee.values()) {
        entry.parts.sort((a, b) => BANK_FIELDS.indexOf(a.fieldName) - BANK_FIELDS.indexOf(b.fieldName));
        entry.sharedWith = entry.parts.flatMap(p => p.sharedWith || []);
    }
    return out;
}

const SharedAccountWarning = ({ people }) => (
    <div role="alert" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 12, padding: '10px 14px', borderRadius: 12, background: C.redL, border: `1px solid ${C.red}`, color: C.red, fontSize: '0.83rem', fontWeight: 600, ...wrapText }}>
        <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
            This account number is already on the record of {people.map(p => `${p.name} (${p.employeeId})`).join(', ')}.
            {' '}Check that it is right before approving.
        </span>
    </div>
);

const ValuePair = ({ current, requested }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
        <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: '10px 14px', minWidth: 140 }}>
            <div style={{ fontSize: '0.68rem', color: C.faint, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Current Value</div>
            <div style={{ fontSize: '0.88rem', color: C.muted, marginTop: 3 }}>{current || '—'}</div>
        </div>
        <ArrowRight size={18} color={C.faint} />
        <div style={{ background: C.blueL, border: `1px solid ${C.blue}33`, borderRadius: 12, padding: '10px 14px', minWidth: 140 }}>
            <div style={{ fontSize: '0.68rem', color: C.blueStrong, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Requested Value</div>
            <div style={{ fontSize: '0.88rem', color: C.text, fontWeight: 700, marginTop: 3 }}>{requested}</div>
        </div>
    </div>
);

// ── Profile Update Card ───────────────────────────────────────────────────────
const ProfileCard = ({ item, onApprove, onReject }) => (
    <div style={cardSx}>
        <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <TypeChip Icon={User} label="Profile" bg={C.blueL} color={C.blueStrong} />
                {statusPill(item.status)}
                <span style={{ fontSize: '0.74rem', color: C.faint }}>{fmtDT(item.requestedAt)}</span>
            </div>
            <h3 style={{ ...VALUE, fontSize: '1rem', margin: '10px 0 0' }}>
                {item.bank ? 'Bank Details' : (item.fieldDisplayName || item.fieldName)} Change
            </h3>
            <div style={empRowSx}>
                <BadgeCheck size={14} color={C.muted} />
                <strong style={{ color: C.text }}>{item.employeeName}</strong>
                <span style={{ fontFamily: MONO, fontSize: '0.76rem', color: C.faint }}>{item.employeeId}</span>
            </div>
            {item.bank ? item.parts.map(part => (
                <div key={part.id}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: C.textMid, marginTop: 12 }}>{part.fieldDisplayName || part.fieldName}</div>
                    <ValuePair current={part.currentValue} requested={part.requestedValue} />
                </div>
            )) : <ValuePair current={item.currentValue} requested={item.requestedValue} />}
            {item.sharedWith?.length > 0 && <SharedAccountWarning people={item.sharedWith} />}
            {item.reason && <p style={{ ...reasonSx, ...wrapText }}>"{item.reason}"</p>}
            {item.remarks && item.status !== 'Pending' && (
                <p style={{ ...reviewNoteSx, ...wrapText }}><UserCheck size={13} style={{ flexShrink: 0 }} /> {item.reviewedBy} — {item.remarks}</p>
            )}
        </div>
        {item.status === 'Pending' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center', flexShrink: 0 }}>
                <button style={approveBtnSx(false)} onClick={() => onApprove(item)}>
                    <CheckCircle2 size={15} /> Approve
                </button>
                <button style={rejectBtnSx(false)} onClick={() => onReject(item)}>
                    <XCircle size={15} /> Reject
                </button>
            </div>
        ) : (
            <div style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                <div style={{ fontSize: '0.78rem', color: C.muted, textAlign: 'right' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><UserCheck size={14} /> {item.status === 'Replaced' ? 'Replaced by a newer request' : `Reviewed by ${item.reviewedBy || '—'}`}</span><br />
                    <small style={{ color: C.faint }}>{fmtDT(item.reviewedAt)}</small>
                </div>
            </div>
        )}
    </div>
);

// ── Empty State ───────────────────────────────────────────────────────────────
// No refresh button here — the header already has the ONE Refresh control, and
// the page auto-refreshes on focus and every 30 s (duplicated buttons confused
// testers; one control per action).
const Empty = ({ label }) => (
    <div style={{ textAlign: 'center', padding: '34px 20px', background: C.white, border: `1px dashed ${C.border}`, borderRadius: 16, marginBottom: 12 }}>
        <Inbox size={36} color={C.faint} style={{ marginBottom: 8 }} />
        <p style={{ color: C.muted, fontSize: '0.88rem', margin: 0 }}>{label}</p>
        <p style={{ color: C.faint, fontSize: '0.76rem', margin: '6px 0 0' }}>
            This list refreshes automatically.
        </p>
    </div>
);

const Skel = ({ h = 96 }) => (
    <div style={{ height: h, borderRadius: 16, background: 'linear-gradient(90deg,#EEF1F6 25%,#E3E8F2 37%,#EEF1F6 63%)', backgroundSize: '400% 100%', animation: 'apShimmer 1.3s ease infinite', marginBottom: 12 }} />
);

// ── History card ──────────────────────────────────────────────────────────────
// Only the kind admin decides. PAYROLL_RUN is intentionally absent: the backend
// no longer returns it here (it is the manager's decision), and keeping a renderer for
// a type that cannot arrive would just hide a regression if it ever came back.
const HISTORY_TYPE = {
    PROFILE_UPDATE: { Icon: User, label: 'Profile', bg: '#E8F1FB', color: '#1B6FC2' },
};

const HistoryCard = ({ item }) => {
    const t = HISTORY_TYPE[item.type] || HISTORY_TYPE.PROFILE_UPDATE;
    return (
        <div style={{ ...cardSx, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <TypeChip Icon={t.Icon} label={t.label} bg={t.bg} color={t.color} />
                    {statusPill(item.decision)}
                    <span style={{ ...VALUE, fontSize: '0.92rem' }}>
                        {item.employeeName || item.employeeId || '—'}
                    </span>
                </div>
                <div style={{ color: C.textMid, fontSize: '0.86rem' }}>{item.detail}</div>
                {item.reason && (
                    <div style={{ color: C.faint, fontSize: '0.8rem', fontStyle: 'italic', ...wrapText }}>
                        “{item.reason}”
                    </div>
                )}
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ ...LABEL }}>Decided by</div>
                <div style={{ ...VALUE, fontSize: '0.88rem' }}>{item.decidedBy || '—'}</div>
                <div style={{ color: C.faint, fontSize: '0.78rem', marginTop: 3 }}>{fmtDT(item.decidedAt)}</div>
            </div>
        </div>
    );
};

// ── Main Page ─────────────────────────────────────────────────────────────────
// Admin approves profile updates — nothing else. Payroll sign-off is split
// across the roles that actually perform it: HR checks attendance, the MANAGER checks
// the salary calculation. Admin approving its own payroll run was self-approval, so
// the Payroll Runs tab is gone from here; those live on the HR and manager panels.
//
// "Show Reviewed" used to be a filter toggle that ADDED reviewed items below the
// pending ones under whichever nav tab was active, while being styled identically
// to the nav-tab pills. That made it look like two tabs were "selected" and showing
// combined data at once — reported as broken even though the toggle itself worked.
// It's now a real exclusive tab like the others: selecting it shows ONLY reviewed
// items, and selecting any other tab deselects it, same single-selection semantics
// as All/Profile Updates/History.
const TABS = [
    { key: 'all',      label: 'All',             Icon: LayoutGrid },
    { key: 'profile',  label: 'Profile Updates', Icon: User },
    { key: 'reviewed', label: 'Show Reviewed',   Icon: Eye },
    { key: 'history',  label: 'History',         Icon: History },
];
// History is rendered after a divider — it reads a different data source (the
// append-only ledger) than the other three, which all filter the same profileItems.
const navTabs = TABS.filter(t => t.key !== 'history');
const historyTab = TABS.find(t => t.key === 'history');

const Approvals = () => {
    const [tab, setTab] = useState('all');
    const [profileItems, setProfileItems] = useState([]);
    const [counts, setCounts]             = useState({ profileUpdates: 0, total: 0 });
    const [loading, setLoading]           = useState(true);
    // No `acting` flag any more: the card buttons only open the decision modal, which is
    // synchronous. The in-flight state belongs to the modal's own confirm button.

    // decision modal state — serves both approve and reject
    const [rejectModal, setRejectModal]   = useState(null); // { item, type, action }
    const [rejectLoading, setRejectLoading] = useState(false);

    // ── fetch all data ──────────────────────────────────────────────────────
    // allSettled, not all: one failing call must not blank the whole page to
    // zeros (QA bug DASH-004) — whatever loaded still renders, and the toast
    // names exactly which section failed.
    // `silent` skips the spinner + error toast — used by the background
    // auto-refresh so the page never flickers while it keeps itself current.
    //
    // Always fetch status=all (pending + reviewed) — the "Show Reviewed" tab is a pure
    // client-side filter over this same data (see pendingProfile/reviewedProfile below),
    // never a re-fetch. Fetching everything once makes switching tabs instant and keeps
    // `tab` out of this callback's deps, so flipping tabs never re-triggers the effect
    // below or flips the page-wide `loading` flag back on.
    const fetchAll = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);

        const [cntRes, profRes] = await Promise.allSettled([
            api.get('/admin/approvals/count'),
            api.get('/admin/approvals/profile-updates?status=all'),
        ]);

        if (cntRes.status === 'fulfilled') setCounts(cntRes.value.data);
        if (profRes.status === 'fulfilled')
            setProfileItems(Array.isArray(profRes.value.data) ? profRes.value.data : []);

        const failed = [
            cntRes.status === 'rejected' && 'counts',
            profRes.status === 'rejected' && 'profile updates',
        ].filter(Boolean);
        if (failed.length > 0 && !silent) {
            console.error('Approvals fetch error', { cntRes, profRes });
            toast.error(`Failed to load: ${failed.join(', ')}. Other sections are up to date.`);
        }
        if (!silent) setLoading(false);
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // ── auto-refresh (QA bug APR-001) ───────────────────────────────────────
    // Approvals arrive from OTHER users' actions (an employee edits their profile,
    // a payroll run reaches manager review), so a page that fetches only on mount
    // goes stale while open. Re-fetch silently when the window regains focus
    // and every 30 s while the tab is visible — no manual refresh needed.
    useEffect(() => {
        const onFocus = () => fetchAll(true);
        window.addEventListener('focus', onFocus);
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') fetchAll(true);
        }, 30000);
        return () => { window.removeEventListener('focus', onFocus); clearInterval(timer); };
    }, [fetchAll]);

    // ── approval history (lazy — loaded when the History tab is opened) ─────
    const [historyItems, setHistoryItems]     = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyLoaded, setHistoryLoaded]   = useState(false);

    const fetchHistory = useCallback(async () => {
        setHistoryLoading(true);
        try {
            const res = await api.get('/admin/approvals/history');
            setHistoryItems(Array.isArray(res.data) ? res.data : []);
            setHistoryLoaded(true);
        } catch (err) {
            console.error('Approval history fetch error', err);
            toast.error('Failed to load approval history.');
        } finally {
            setHistoryLoading(false);
        }
    }, []);

    useEffect(() => {
        if (tab === 'history' && !historyLoaded) fetchHistory();
    }, [tab, historyLoaded, fetchHistory]);

    // ── decision flow ───────────────────────────────────────────────────────
    // Both verbs go through the same modal so the approver can attach a reason either
    // way. Approving used to POST straight from the button with nothing recorded but
    // the fact that it happened.
    const openDecision = (item, type, action) => setRejectModal({ item, type, action });

    const confirmDecision = async (reason) => {
        if (!rejectModal) return;
        const { item, action } = rejectModal;
        const endpoint = `/admin/approvals/profile-updates/${item.id}/${action}`;

        setRejectLoading(true);
        try {
            await api.put(endpoint, { reason });

            if (action === 'approve') {
                toast.success(`${item.bank ? 'Bank details' : (item.fieldDisplayName || item.fieldName)} update approved & applied.`);
            } else {
                toast.success('Request rejected.');
            }
            setRejectModal(null);
            setHistoryLoaded(false); // new decision → history is stale
            fetchAll();
        } catch (err) {
            // Surface the server's own message — a blank rejection reason comes back as
            // a 400 explaining exactly that, which is more useful than "failed".
            toast.error(err?.response?.data?.error
                || (action === 'approve' ? 'Approval failed.' : 'Rejection failed.'));
            // 409: what is on screen is out of date (the employee has asked again). Show what is waiting now.
            if (err?.response?.status === 409) {
                setRejectModal(null);
                fetchAll();
            }
        }
        finally { setRejectLoading(false); }
    };

    // ── render ───────────────────────────────────────────────────────────────
    const pendingProfile  = asDecisions(profileItems.filter(i => i.status === 'Pending'));
    const totalPending    = pendingProfile.length;
    const reviewedProfile = profileItems.filter(i => i.status !== 'Pending');

    const showProfile  = tab === 'all' || tab === 'profile';
    const showReviewed = tab === 'reviewed';

    const stats = [
        { label: 'Total Pending',   val: counts.total,          color: C.blue },
        { label: 'Profile Updates', val: counts.profileUpdates, color: C.blueBright },
    ];

    const tabBadge = (n) => n > 0 && (
        <span style={{ marginLeft: 2, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 99, background: C.amber, color: C.navy, fontSize: '0.68rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
    );

    return (
        <div style={{ position: 'relative', margin: '-2rem -2rem -3rem', padding: '2rem 2rem 3rem', minHeight: 'calc(100vh - 52px)', background: C.bg, fontFamily: "'Inter', sans-serif" }}>
            <style>{`
                @keyframes apShimmer { 0%{background-position:100% 0} 100%{background-position:-100% 0} }
                @keyframes apSpin { to { transform: rotate(360deg) } }
                .apSpin { animation: apSpin 0.9s linear infinite; }
            `}</style>

            <div style={{ position: 'relative', maxWidth: 1180, margin: '0 auto' }}>

                {/* ── Header ───────────────────────────────────────────────────── */}
                <Motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                    <div>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 99, background: C.blueL, color: C.blue, fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
                            <ClipboardCheck size={13} /> Approvals Queue
                        </span>
                        <h1 style={{ ...VALUE, fontSize: '2rem', margin: '12px 0 4px' }}>Approvals</h1>
                        <p style={{ color: C.muted, fontSize: '0.9rem', margin: 0 }}>Review and process pending requests</p>
                    </div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <button
                            onClick={() => (tab === 'history' ? fetchHistory() : fetchAll())}
                            disabled={loading || historyLoading}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 11, border: `1px solid ${C.border}`, background: C.white, color: C.textMid, fontWeight: 600, fontSize: '0.83rem', cursor: (loading || historyLoading) ? 'wait' : 'pointer', fontFamily: 'inherit' }}>
                            <RefreshCw size={14} className={(loading || historyLoading) ? 'apSpin' : ''} /> Refresh
                        </button>
                    </div>
                </Motion.div>

                {/* ── Summary Stats ────────────────────────────────────────────── */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 14, marginBottom: 18 }}>
                    {stats.map(s => (
                        <div key={s.label} style={{ position: 'relative', background: C.white, border: `1px solid ${C.border}`, borderRadius: 16, padding: '16px 20px', overflow: 'hidden', boxShadow: '0 1px 2px rgba(11,27,51,0.04), 0 12px 30px -22px rgba(27,111,194,0.25)' }}>
                            <div style={{ position: 'absolute', top: 0, left: 0, width: 3, height: '100%', background: s.color, opacity: 0.85 }} />
                            <div style={{ ...VALUE, fontSize: '1.7rem', fontFamily: MONO, fontVariantNumeric: 'tabular-nums' }}>{s.val}</div>
                            <div style={{ ...LABEL, marginTop: 4 }}>{s.label}</div>
                        </div>
                    ))}
                </div>

                {/* ── Tabs ─────────────────────────────────────────────────────── */}
                {/* All four are real, mutually exclusive tabs driven by the single `tab` state —
                    only one is ever active at once. History sits after a thin divider since it
                    reads a different data source (the append-only ledger) than the other three,
                    which all filter the same profileItems. */}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
                    {navTabs.map(t => {
                        const active = tab === t.key;
                        return (
                            <button
                                key={t.key}
                                onClick={() => setTab(t.key)}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 99,
                                    border: `1px solid ${active ? C.blue : C.border}`,
                                    background: active ? C.blueL : C.white,
                                    color: active ? C.blueStrong : C.textMid,
                                    fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer', fontFamily: 'inherit',
                                    boxShadow: active ? 'inset 0 -2px 0 ' + C.amber : 'none',
                                }}
                            >
                                <t.Icon size={14} />
                                {t.label}
                                {t.key === 'all' && tabBadge(totalPending)}
                                {t.key === 'profile' && tabBadge(pendingProfile.length)}
                            </button>
                        );
                    })}

                    <span style={{ width: 1, alignSelf: 'stretch', background: C.border, margin: '0 2px' }} />

                    {historyTab && (() => {
                        const active = tab === historyTab.key;
                        return (
                            <button
                                onClick={() => setTab(historyTab.key)}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 99,
                                    border: `1px solid ${active ? C.blue : C.border}`,
                                    background: active ? C.blueL : C.white,
                                    color: active ? C.blueStrong : C.textMid,
                                    fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer', fontFamily: 'inherit',
                                    boxShadow: active ? 'inset 0 -2px 0 ' + C.amber : 'none',
                                }}
                            >
                                <historyTab.Icon size={14} />
                                {historyTab.label}
                            </button>
                        );
                    })()}
                </div>

                {/* ── Content ──────────────────────────────────────────────────── */}
                {loading ? (
                    <div>
                        <Skel /><Skel /><Skel h={72} />
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                        {/* Profile Updates — pending only; reviewed requests live on their own tab now */}
                        {showProfile && (
                            <section>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: C.text, fontSize: '0.8rem', marginBottom: 12 }}>
                                    <User size={15} color={C.blue} />
                                    Profile Updates
                                    {pendingProfile.length > 0 && (
                                        <Badge tone="info">{pendingProfile.length} pending</Badge>
                                    )}
                                </div>
                                {pendingProfile.length === 0
                                    ? <Empty label="No profile update requests" onRefresh={fetchAll} />
                                    : pendingProfile.map(item => (
                                        <ProfileCard
                                            key={item.id}
                                            item={item}
                                            onApprove={i => openDecision(i, 'profile', 'approve')}
                                            onReject={i => openDecision(i, 'profile', 'reject')}
                                        />
                                    ))
                                }
                            </section>
                        )}

                        {/* Show Reviewed — every decided profile-update request, read-only */}
                        {showReviewed && (
                            <section>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: C.text, fontSize: '0.8rem', marginBottom: 12 }}>
                                    <Eye size={15} color={C.blue} />
                                    Reviewed Requests
                                    {reviewedProfile.length > 0 && (
                                        <Badge tone="neutral">{reviewedProfile.length} reviewed</Badge>
                                    )}
                                </div>
                                {reviewedProfile.length === 0
                                    ? <Empty label="No reviewed requests yet" onRefresh={fetchAll} />
                                    : reviewedProfile.map(item => (
                                        <ProfileCard key={item.id} item={item} />
                                    ))
                                }
                            </section>
                        )}

                        {/* Approval History — every decided request, newest first */}
                        {tab === 'history' && (
                            <section>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, ...LABEL, color: C.text, fontSize: '0.8rem', marginBottom: 12 }}>
                                    <History size={15} color={C.blue} />
                                    Approval History
                                    {historyItems.length > 0 && (
                                        <Badge tone="neutral">{historyItems.length} decisions</Badge>
                                    )}
                                </div>
                                {historyLoading
                                    ? <div><Skel h={64} /><Skel h={64} /><Skel h={64} /></div>
                                    : historyItems.length === 0
                                        ? <Empty label="No approval decisions yet" onRefresh={fetchHistory} />
                                        : historyItems.map((h, i) => <HistoryCard key={i} item={h} />)
                                }
                            </section>
                        )}

                    </div>
                )}

                {/* ── Decision Modal (approve or reject, both with a reason) ───── */}
                {rejectModal && (
                    <DecisionModal
                        item={rejectModal.item}
                        type={rejectModal.type}
                        action={rejectModal.action}
                        onConfirm={confirmDecision}
                        onCancel={() => setRejectModal(null)}
                        loading={rejectLoading}
                    />
                )}
            </div>
        </div>
    );
};

export default Approvals;
