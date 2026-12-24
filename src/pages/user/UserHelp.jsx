import { wrapText, TICKET_MAX_LENGTH } from '../../utils/textLimits';
import { categoryLabel } from '../../utils/ticketCategories';
import CreateTicketDialog from './CreateTicketDialog';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import api from '../../services/api';
import styles from './UserHelp.module.css';
import { formatDateTimeIST } from '../../utils/dateTime';
import { lastActivityText } from '../../utils/ticketTimes';

const fmtDate = (d) => formatDateTimeIST(d) || '—';   // IST with the zone written out, never the device zone (HR-TAX-001)

const STATUS_COLORS = {
    OPEN: { bg: 'var(--color-primary-light)', text: 'var(--color-primary)' },
    IN_PROGRESS: { bg: 'var(--color-warning-light)', text: 'var(--color-warning-text)' },
    RESOLVED: { bg: 'var(--color-success-light)', text: 'var(--color-success)' },
    CLOSED: { bg: 'var(--color-surface-sunken)', text: 'var(--color-ink-muted)' },
};

const UserHelp = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [activeCategory, setActiveCategory] = useState('All');
    const [expandedId, setExpandedId] = useState(null); // Track currently open FAQ

    const toggleFaq = (index) => {
        setExpandedId(expandedId === index ? null : index);
    };

    // ── Support tickets ──────────────────────────────────────────────────────
    const [tickets, setTickets] = useState([]);
    const [ticketsLoading, setTicketsLoading] = useState(true);
    const [createOpen, setCreateOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [activeTicket, setActiveTicket] = useState(null); // full thread when viewing one
    const [replyText, setReplyText] = useState('');
    const [replying, setReplying] = useState(false);

    const location = useLocation();
    const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
    const ticketQuery = searchParams.get('ticket');

    const loadTickets = useCallback(async () => {
        setTicketsLoading(true);
        try {
            const { data } = await api.get('/employee/support-tickets');
            setTickets(Array.isArray(data?.data) ? data.data : []);
        } catch {
            setTickets([]);
        } finally {
            setTicketsLoading(false);
        }
    }, []);

    useEffect(() => { loadTickets(); }, [loadTickets]);

    useEffect(() => {
        const onTicketUpdated = () => {
            loadTickets();
            if (activeTicket?.id) {
                openTicket(activeTicket.id);
            }
        };
        const onStorage = (e) => {
            if (e.key === 'ofps_ticket_updated') {
                onTicketUpdated();
            }
        };
        window.addEventListener('ticket-updated', onTicketUpdated);
        window.addEventListener('storage', onStorage);
        window.addEventListener('focus', onTicketUpdated);

        // Auto-poll every 5 seconds while a ticket thread is actively open so staff replies appear in real-time
        let pollTimer = null;
        if (activeTicket?.id) {
            pollTimer = setInterval(() => {
                openTicket(activeTicket.id);
            }, 5000);
        }

        return () => {
            window.removeEventListener('ticket-updated', onTicketUpdated);
            window.removeEventListener('storage', onStorage);
            window.removeEventListener('focus', onTicketUpdated);
            if (pollTimer) clearInterval(pollTimer);
        };
    }, [loadTickets, activeTicket?.id]);

    // The popup checks that a category, subject and description are filled in; this only sends them.
    const submitTicket = async (form) => {
        setSubmitting(true);
        try {
            await api.post('/employee/support-tickets', form);
            window.dispatchEvent(new CustomEvent('ticket-updated'));
            localStorage.setItem('ofps_ticket_updated', Date.now().toString());
            toast.success('Ticket submitted.');
            setCreateOpen(false);
            loadTickets();
        } catch (e) {
            toast.error(e.response?.data?.message || 'Could not submit the ticket.');
        } finally {
            setSubmitting(false);
        }
    };

    const openTicket = async (id) => {
        try {
            const { data } = await api.get(`/employee/support-tickets/${id}`);
            const loaded = data?.data || null;
            setActiveTicket(loaded);
            if (loaded) {
                setTickets((prev) => prev.map((t) => (String(t.id) === String(id) ? { ...t, unreadCount: 0 } : t)));
                window.dispatchEvent(new CustomEvent('notifications-updated'));
            }
        } catch {
            toast.error('Could not load this ticket.');
        }
    };

    useEffect(() => {
        if (ticketQuery) {
            openTicket(ticketQuery);
        }
    }, [ticketQuery]);

    const sendReply = async () => {
        if (!replyText.trim() || !activeTicket) return;
        setReplying(true);
        try {
            await api.post(`/employee/support-tickets/${activeTicket.id}/reply`, { message: replyText.trim() });
            setReplyText('');
            await openTicket(activeTicket.id);
            loadTickets();
            window.dispatchEvent(new CustomEvent('ticket-updated'));
            localStorage.setItem('ofps_ticket_updated', Date.now().toString());
        } catch (e) {
            toast.error(e.response?.data?.message || 'Could not send your reply.');
        } finally {
            setReplying(false);
        }
    };

    const categories = ['All', 'Attendance', 'Payroll', 'Profile', 'Technical'];

    const faqs = [
        // Leave - Removed

        // Attendance
        { category: 'Attendance', question: 'How do I correct an attendance error?', answer: 'If you notice a discrepancy (e.g., marked absent when present), please raise a support ticket under the "Attendance" category below with your correction details, or email HR directly. There is no automated regularization request in the portal — HR reviews and corrects attendance manually.' },

        // Payroll
        { category: 'Payroll', question: 'When are payslips generated?', answer: 'Payslips are generated on the last working day of the month. You will receive an email notification, and they will be available in "My Payslips".' },
        { category: 'Payroll', question: 'How can I download Form 16?', answer: 'Form 16 download isn\'t available in the portal yet. Please contact HR or the payroll team directly if you need your Form 16 for the financial year.' },
        { category: 'Payroll', question: 'My salary was credited incorrectly. What should I do?', answer: 'Please review your payslip for any discrepancies. If you still find an error, raise a ticket via the "Payroll Helpdesk" or email payroll@oryfolks.com immediately.' },

        // Profile
        { category: 'Profile', question: 'How do I update my bank details?', answer: 'Bank and compliance details (bank account, PAN, Aadhaar, etc.) cannot be self-edited in the portal. Contact HR directly to update them.' },
        { category: 'Profile', question: 'How do I change my password?', answer: 'Open "Settings" from the menu and use the "Change Password" card: enter your current password, then the new one twice. The new password needs at least 8 characters, with an uppercase letter, a lowercase letter, a number and a symbol. You stay signed in where you made the change; every other browser and device signed in to your account is signed out.' },

        // Technical
        { category: 'Technical', question: 'The app is loading slowly. What should I do?', answer: 'Please clear your browser cache and cookies. If the issue persists, check your internet connection or try accessing the portal via a different browser.' },
        { category: 'Technical', question: 'I cannot log in to my account.', answer: 'Sign in with your company e-mail address and your password. After five wrong attempts in a row, sign-in is locked for 15 minutes. If you forgot your password, choose "Forgot password?" on the sign-in page: a code is e-mailed to you and you then set a new password. If the code does not arrive, tell your Admin: the mail settings may need attention.' }
    ];

    const filteredFaqs = useMemo(() => {
        return faqs.filter(faq => {
            const matchesSearch = faq.question.toLowerCase().includes(searchTerm.toLowerCase()) || faq.answer.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesCategory = activeCategory === 'All' || faq.category === activeCategory;
            return matchesSearch && matchesCategory;
        });
    // faqs is a static literal rebuilt each render; only the filter inputs should recompute this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchTerm, activeCategory]);

    return (
        <div className={styles.container}>
            <div className={styles.header}>
                <h1>Help & Support</h1>
                <p>Search our knowledge base or get in touch with support</p>
            </div>

            {/* Search Bar */}
            <div style={{ marginBottom: '32px', position: 'relative' }}>
                <span className="material-icons" style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-ink-muted)' }}>search</span>
                <input
                    type="text"
                    placeholder="Search for answers (e.g., 'attendance', 'salary')..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{
                        width: '100%',
                        padding: '14px 14px 14px 48px',
                        border: '1px solid var(--color-hairline)',
                        borderRadius: '12px',
                        fontSize: '1rem',
                        outline: 'none',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                    }}
                />
            </div>

            {/* Category Filter */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', flexWrap: 'wrap' }}>
                {categories.map(cat => (
                    <button
                        key={cat}
                        onClick={() => setActiveCategory(cat)}
                        style={{
                            padding: '8px 16px',
                            borderRadius: '20px',
                            border: '1px solid',
                            borderColor: activeCategory === cat ? 'var(--color-ink)' : 'var(--color-hairline)',
                            background: activeCategory === cat ? 'var(--color-ink)' : 'white',
                            color: activeCategory === cat ? 'white' : 'var(--color-ink-muted)',
                            cursor: 'pointer',
                            fontSize: '0.9rem',
                            fontWeight: '500',
                            transition: 'all 0.2s'
                        }}
                    >
                        {cat}
                    </button>
                ))}
            </div>

            <div className={styles.section}>
                <h2 className={styles.sectionTitle}>
                    {activeCategory === 'All' ? 'Frequently Asked Questions' : `${activeCategory} FAQs`}
                </h2>
                <div className={styles.faqList}>
                    {filteredFaqs.length > 0 ? (
                        filteredFaqs.map((faq, index) => {
                            const isOpen = expandedId === index;
                            return (
                                <div
                                    key={index}
                                    className={`${styles.faqItem} ${isOpen ? styles.open : ''}`}
                                    onClick={() => toggleFaq(index)}
                                >
                                    <div className={styles.question}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                            <span className="material-icons" style={{ color: isOpen ? 'var(--color-primary)' : 'var(--color-ink-muted)', transition: 'color 0.2s' }}>
                                                {isOpen ? 'help' : 'help_outline'}
                                            </span>
                                            {faq.question}
                                        </div>
                                        <span className="material-icons" style={{
                                            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                                            transition: 'transform 0.3s',
                                            color: 'var(--color-ink-muted)'
                                        }}>
                                            expand_more
                                        </span>
                                    </div>
                                    <div className={styles.answer}>
                                        <div>{faq.answer}</div>
                                        <div style={{ marginTop: '12px' }}>
                                            <span style={{ fontSize: '0.75rem', background: 'var(--color-surface-sunken)', padding: '4px 8px', borderRadius: '4px', color: 'var(--color-ink-muted)' }}>
                                                {faq.category}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--color-ink-muted)', background: 'var(--color-surface-page)', borderRadius: '12px' }}>
                            <span className="material-icons" style={{ fontSize: '48px', marginBottom: '16px', color: 'var(--color-hairline)' }}>search_off</span>
                            <p>No results found for "{searchTerm}". Try a different keyword.</p>
                        </div>
                    )}
                </div>
            </div>

            <div className={styles.section}>
                <h2 className={styles.sectionTitle}>Still need help?</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                    <div className={styles.contactCard}>
                        <div style={{ width: '48px', height: '48px', background: 'var(--color-primary-light)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: 'var(--color-primary)' }}>
                            <span className="material-icons">email</span>
                        </div>
                        <div className={styles.contactTitle}>Email Support</div>
                        <p className={styles.contactInfo}>
                            Get a response within 24 hours.<br />
                            <a href="mailto:support@oryfolks.com" style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: '500' }}>support@oryfolks.com</a>
                        </p>
                    </div>

                    <div className={styles.contactCard}>
                        <div style={{ width: '48px', height: '48px', background: 'var(--color-primary-light)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: 'var(--color-primary)' }}>
                            <span className="material-icons">support_agent</span>
                        </div>
                        <div className={styles.contactTitle}>Raise a Ticket</div>
                        <p className={styles.contactInfo}>
                            Get help from HR/Admin, tracked start to finish.
                        </p>
                        <button className={styles.contactBtn} onClick={() => setCreateOpen(true)}>Create Ticket</button>
                    </div>
                </div>
            </div>

            {/* ── My Tickets ─────────────────────────────────────────── */}
            <div className={styles.section}>
                <h2 className={styles.sectionTitle}>My Tickets</h2>
                {ticketsLoading ? (
                    <div style={{ color: 'var(--color-ink-muted)' }}>Loading…</div>
                ) : tickets.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px', color: 'var(--color-ink-muted)', background: 'var(--color-surface-page)', borderRadius: '12px' }}>
                        No tickets yet — click <strong>Create Ticket</strong> above if you need help.
                    </div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {tickets.map((t) => {
                            const c = STATUS_COLORS[t.status] || STATUS_COLORS.OPEN;
                            const unread = Number(t.unreadCount) || 0;
                            return (
                                <div key={t.id} onClick={() => openTicket(t.id)}
                                    style={{
                                        background: 'white',
                                        border: unread > 0 ? '1.5px solid var(--color-danger)' : '1px solid var(--color-hairline)',
                                        borderRadius: 12,
                                        padding: '14px 18px', cursor: 'pointer', display: 'flex',
                                        justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                                    }}>
                                    <div>
                                        <div style={{ fontWeight: 600, color: 'var(--color-ink)' }}>{t.subject}</div>
                                        <div style={{ fontSize: '0.78rem', color: 'var(--color-ink-muted)', marginTop: 2 }}>
                                            {/* raised, and when anyone last wrote on it: a fresh reply on an old ticket shows its own time */}
                                            #{t.id} · {categoryLabel(t.category)} · Raised {fmtDate(t.createdAt)}{lastActivityText(t)}{t.assignedTo ? ` · Handled by ${t.assignedTo}` : ''}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        {unread > 0 && (
                                            <span
                                                data-testid={`ticket-unread-${t.id}`}
                                                title={`${unread} unread message${unread === 1 ? '' : 's'} — click to open chat`}
                                                style={{
                                                    background: 'var(--color-danger)', color: '#fff', padding: '4px 10px',
                                                    borderRadius: 20, fontSize: '0.72rem', fontWeight: 700, minWidth: 24, textAlign: 'center',
                                                }}>
                                                {unread} new
                                            </span>
                                        )}
                                        <span style={{ background: c.bg, color: c.text, padding: '4px 12px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700 }}>
                                            {t.status.replace('_', ' ')}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ── Create ticket modal ───────────────────────────────────── */}
            {createOpen && (
                <CreateTicketDialog submitting={submitting} onSubmit={submitTicket} onClose={() => setCreateOpen(false)} />
            )}

            {/* ── Ticket thread modal ───────────────────────────────────── */}
            {activeTicket && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(7,22,48,0.72)', display: 'flex',
                              alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20 }}>
                    <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 520,
                                  maxHeight: '80vh', overflowY: 'auto', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>#{activeTicket.id} · {activeTicket.subject}</h3>
                                <div style={{ fontSize: '0.78rem', color: 'var(--color-ink-muted)', marginTop: 4 }}>
                                    {categoryLabel(activeTicket.category)} · {activeTicket.status.replace('_', ' ')}{activeTicket.assignedTo ? ` · Handled by ${activeTicket.assignedTo}` : ''}
                                </div>
                                {activeTicket.createdAt && (
                                    <div style={{ fontSize: '0.75rem', color: 'var(--color-ink-muted)', marginTop: 2 }}>
                                        Raised {fmtDate(activeTicket.createdAt)}{lastActivityText(activeTicket)}
                                    </div>
                                )}
                            </div>
                            <button onClick={() => setActiveTicket(null)}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.2rem', color: 'var(--color-ink-muted)' }}>×</button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                            {(activeTicket.messages || []).map((m) => (
                                <div key={m.id} style={{
                                    alignSelf: m.senderType === 'EMPLOYEE' ? 'flex-end' : 'flex-start',
                                    maxWidth: '80%', background: m.senderType === 'EMPLOYEE' ? 'var(--color-primary-light)' : 'var(--color-surface-sunken)',
                                    borderRadius: 12, padding: '10px 14px',
                                }}>
                                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-ink-muted)', marginBottom: 3 }}>
                                        {m.senderType === 'EMPLOYEE' ? 'You' : `${m.senderName || 'Staff'} (Support)`} · {fmtDate(m.createdAt)}
                                    </div>
                                    <div style={{ fontSize: '0.87rem', color: 'var(--color-ink)', ...wrapText }}>{m.message}</div>
                                </div>
                            ))}
                        </div>

                        <div style={{ display: 'flex', gap: 8 }}>
                            <input type="text" value={replyText} maxLength={TICKET_MAX_LENGTH} placeholder="Type a reply…"
                                onChange={(e) => setReplyText(e.target.value)}
                                onKeyDown={(e) => { if (e.key === 'Enter') sendReply(); }}
                                style={{ flex: 1, padding: '9px 12px', borderRadius: 8, border: '1px solid var(--color-hairline)', fontSize: '0.87rem' }} />
                            <button onClick={sendReply} disabled={replying || !replyText.trim()}
                                style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: 'var(--color-primary)', color: '#fff', fontWeight: 700, cursor: replying ? 'wait' : 'pointer' }}>
                                Send
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default UserHelp;
