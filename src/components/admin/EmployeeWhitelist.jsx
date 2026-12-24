import React, { useState, useEffect, useRef } from 'react';
import { Mail, Trash2, MailPlus, Users } from 'lucide-react';
import api from '../../services/api';
import { C, fonts, Button, PageHeader, StatCard } from '../ui-kit';

/* Aspiring Intelligence restyle — visual layer only, behavior unchanged. */

const EmployeeWhitelist = () => {
    const [whitelist, setWhitelist] = useState([]);
    const [newEmail, setNewEmail] = useState('');
    const [bulkEmails, setBulkEmails] = useState('');
    const [message, setMessage] = useState({ type: '', text: '' });
    const [showBulkAdd, setShowBulkAdd] = useState(false);
    const [loading, setLoading] = useState(true);
    const emailInputRef = useRef(null);

    useEffect(() => {
        loadWhitelist();
    }, []);

    const loadWhitelist = async () => {
        try {
            const res = await api.get('/auth/whitelist');
            setWhitelist(res.data);
        } catch {
            setMessage({ type: 'error', text: 'Failed to load whitelist from server' });
        } finally {
            setLoading(false);
        }
    };

    const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const handleAddEmail = async (e) => {
        e.preventDefault();
        const email = newEmail.trim().toLowerCase();
        if (!EMAIL_RX.test(email)) {
            setMessage({ type: 'error', text: `"${newEmail}" is not a valid email address` });
            setTimeout(() => setMessage({ type: '', text: '' }), 3000);
            return;
        }
        if (whitelist.some(w => (w.email || w).toLowerCase() === email)) {
            setMessage({ type: 'error', text: `${email} is already whitelisted` });
            setTimeout(() => setMessage({ type: '', text: '' }), 3000);
            return;
        }
        try {
            await api.post('/auth/whitelist', { email });
            setMessage({ type: 'success', text: 'Email successfully added to whitelist' });
            setNewEmail('');
            loadWhitelist();
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to add email' });
        }
        setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    };

    const handleRemoveEmail = async (email) => {
        if (window.confirm(`Remove ${email} from whitelist?`)) {
            try {
                // Determine ID if needed, wait backend expects /api/auth/whitelist with email in body?
                // The mock utils just passed email. We will DELETE /api/auth/whitelist?email=...
                await api.delete(`/auth/whitelist?email=${email}`);
                setMessage({ type: 'success', text: 'Email removed' });
                loadWhitelist();
            } catch {
                setMessage({ type: 'error', text: 'Failed to remove email' });
            }
            setTimeout(() => setMessage({ type: '', text: '' }), 3000);
        }
    };

    const handleBulkAdd = async (e) => {
        e.preventDefault();
        const lines = bulkEmails.split(/[\n,;]+/).map(l => l.trim().toLowerCase()).filter(Boolean);
        const invalid = lines.filter(l => !EMAIL_RX.test(l));
        if (invalid.length > 0) {
            setMessage({ type: 'error', text: `Invalid email(s): ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? ` and ${invalid.length - 3} more` : ''}` });
            setTimeout(() => setMessage({ type: '', text: '' }), 5000);
            return;
        }
        const existing = new Set(whitelist.map(w => (w.email || w).toLowerCase()));
        const emailArray = [...new Set(lines)].filter(l => !existing.has(l));
        if (emailArray.length === 0) {
            setMessage({ type: 'error', text: 'All of those emails are already whitelisted.' });
            setTimeout(() => setMessage({ type: '', text: '' }), 5000);
            return;
        }

        try {
            const res = await api.post('/auth/whitelist/bulk', { emails: emailArray });

            // Assume backend returns added/duplicate counts
            const addedCount = res.data.added || emailArray.length;
            setMessage({ type: 'success', text: `Added ${addedCount} email(s) successfully.` });

            setBulkEmails('');
            loadWhitelist();
            setShowBulkAdd(false);
        } catch {
            setMessage({ type: 'error', text: 'Failed to perform bulk whitelist addition' });
        }

        setTimeout(() => setMessage({ type: '', text: '' }), 5000);
    };

    const inputStyle = {
        flex: 1, padding: '10px 14px', background: C.white, border: `1.5px solid ${C.border}`,
        borderRadius: 10, color: C.text, fontSize: '0.88rem', fontFamily: 'inherit',
        outline: 'none', transition: 'border-color 0.15s, box-shadow 0.15s',
    };
    const focusOn = (e) => { e.target.style.borderColor = C.blue; e.target.style.boxShadow = '0 0 0 3px rgba(27,111,194,0.14)'; };
    const focusOff = (e) => { e.target.style.borderColor = C.border; e.target.style.boxShadow = 'none'; };

    const card = {
        background: C.white, border: `1px solid ${C.border}`, borderRadius: 16,
        boxShadow: '0 2px 12px rgba(27,111,194,0.06)',
    };

    return (
        <div style={{ maxWidth: 880, margin: '0 auto', fontFamily: "'Inter', sans-serif" }}>
            <style>{`
                @keyframes wlShimmer { 0%{background-position:100% 0} 100%{background-position:-100% 0} }
                .wlRow:hover { background: #E8F1FB; }
            `}</style>

            <PageHeader
                title="Employee Email Whitelist"
                subtitle="Only whitelisted emails can register for the system"
            />

            {message.text && (
                <div style={{
                    padding: '11px 16px', borderRadius: 12, marginBottom: 16, fontSize: '0.86rem', fontWeight: 600,
                    background: message.type === 'success' ? C.greenL : C.redL,
                    color: message.type === 'success' ? C.green : C.red,
                    border: `1px solid ${message.type === 'success' ? 'rgba(15,164,127,0.3)' : 'rgba(229,72,77,0.3)'}`,
                }}>
                    {message.text}
                </div>
            )}

            {/* Add / bulk actions */}
            <div style={{ ...card, padding: '16px 18px', marginBottom: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <form onSubmit={handleAddEmail} style={{ display: 'flex', gap: 10, flex: '1 1 320px' }}>
                    <input
                        ref={emailInputRef}
                        type="email"
                        placeholder="employee@oryfolks.com"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        required
                        style={inputStyle}
                        onFocus={focusOn}
                        onBlur={focusOff}
                    />
                    <Button variant="primary" type="submit" style={{ whiteSpace: 'nowrap' }}>
                        <MailPlus size={15} /> Add Email
                    </Button>
                </form>

                <Button variant="ghost" onClick={() => setShowBulkAdd(!showBulkAdd)}>
                    {showBulkAdd ? 'Cancel Bulk Add' : 'Bulk Add Emails'}
                </Button>
            </div>

            {showBulkAdd && (
                <div style={{ ...card, padding: '16px 18px', marginBottom: 16 }}>
                    <form onSubmit={handleBulkAdd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: C.textMid, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                            Enter emails (one per line):
                        </label>
                        <textarea
                            value={bulkEmails}
                            onChange={(e) => setBulkEmails(e.target.value)}
                            placeholder="john@oryfolks.com&#10;jane@oryfolks.com&#10;mike@oryfolks.com"
                            rows="6"
                            required
                            style={{ ...inputStyle, resize: 'vertical', fontFamily: fonts.mono, fontSize: '0.82rem' }}
                            onFocus={focusOn}
                            onBlur={focusOff}
                        />
                        <Button variant="cta" type="submit" style={{ alignSelf: 'flex-start' }}>
                            Add All
                        </Button>
                    </form>
                </div>
            )}

            {/* Stats */}
            <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
                <StatCard
                    label="Whitelisted Emails"
                    value={loading ? '—' : whitelist.length}
                    sub="eligible to self-register"
                    icon={<Mail size={20} />}
                    accent="blue"
                />
            </div>

            {/* List */}
            <div style={{ ...card, overflow: 'hidden' }}>
                <div style={{ padding: '14px 18px', borderBottom: `1px solid ${C.border}`, background: '#F7F8FB' }}>
                    <h3 style={{ fontFamily: fonts.display, fontSize: '0.95rem', fontWeight: 700, color: C.text, letterSpacing: '-0.01em', margin: 0 }}>
                        Whitelisted Employees
                    </h3>
                </div>
                {loading ? (
                    <div style={{ padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {[1, 2, 3].map(i => (
                            <div key={i} style={{ height: 38, borderRadius: 10, background: 'linear-gradient(90deg,#EEF1F6 25%,#E3E8F2 37%,#EEF1F6 63%)', backgroundSize: '400% 100%', animation: 'wlShimmer 1.3s ease infinite' }} />
                        ))}
                    </div>
                ) : whitelist.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '48px 24px' }}>
                        <span style={{ display: 'inline-flex', width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', background: C.blueL, color: C.blue, marginBottom: 12 }}>
                            <Users size={24} />
                        </span>
                        <h4 style={{ fontFamily: fonts.display, fontSize: '1rem', fontWeight: 700, color: C.text, margin: '0 0 4px' }}>No emails in whitelist</h4>
                        <p style={{ color: C.muted, fontSize: '0.85rem', margin: '0 0 16px' }}>Add an email above to allow an employee to self-register.</p>
                        <Button variant="primary" onClick={() => emailInputRef.current?.focus()} style={{ padding: '9px 18px', fontSize: '0.84rem' }}>
                            <MailPlus size={15} /> Add first email
                        </Button>
                    </div>
                ) : (
                    <div>
                        {whitelist.map((email, index) => (
                            <div key={index} className="wlRow" style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                padding: '11px 18px', borderBottom: index < whitelist.length - 1 ? `1px solid ${C.border}` : 'none',
                                transition: 'background 0.12s',
                            }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: C.text, fontSize: '0.88rem', fontWeight: 500 }}>
                                    <span style={{ display: 'inline-flex', width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', background: C.blueL, color: C.blue }}>
                                        <Mail size={14} />
                                    </span>
                                    {email}
                                </span>
                                <button
                                    onClick={() => handleRemoveEmail(email)}
                                    title="Remove from whitelist"
                                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '6px 8px', borderRadius: 8, color: C.red, display: 'inline-flex' }}
                                    onMouseEnter={e => e.currentTarget.style.background = C.redL}
                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default EmployeeWhitelist;
