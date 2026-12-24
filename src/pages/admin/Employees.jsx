import { formatCalendarDate } from '../../utils/dateTime';
import React, { useState, useEffect } from 'react';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import {
    Users, UserPlus, Download, Upload, Search, SearchX, Trash2, RotateCcw,
    MoreVertical, ChevronDown, ChevronUp, AlertTriangle, ExternalLink, Pencil, Archive, User, UserCog,
} from 'lucide-react';
import api from '../../services/api';
import AddEmployeeWizard from '../../components/employees/AddEmployeeWizard';
import EditEmployeeModal from '../../components/employees/EditEmployeeModal';
import ChangeStatusModal from '../../components/employees/ChangeStatusModal';
import BulkUploadModal from '../../components/employees/BulkUploadModal';
import { useCompanyData } from '../../context/CompanyDataContext';
import { useAuth } from '../../context/AuthContext';
import EmployeeDrawer from './components/EmployeeDrawer';
import { C, GRADIENT, fonts, Button } from '../../components/ui-kit';

/* ══════════════════════════════════════════════════════════════════════════
   Admin · Employee Directory — Aspiring Intelligence (blue/amber duotone).
   Visual layer only — all data fetching, handlers and behavior unchanged.
   ══════════════════════════════════════════════════════════════════════════ */

const LABEL = { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: C.faint };
const cellTh = { padding: '12px 16px', textAlign: 'left', ...LABEL, fontSize: '0.68rem', whiteSpace: 'nowrap', background: 'var(--color-surface-page)', borderBottom: `1px solid ${C.border}` };
const cellTd = { padding: '13px 16px', fontSize: '0.86rem', color: C.textMid, borderBottom: `1px solid ${C.border}` };

// Status → color, keyed off the same `status` string PayrollService reads to zero
// out PF/PT during probation — so the badge never disagrees with what's actually
// happening to the employee's pay. "Active" alone (no Probation/Intern badge) is
// the "full-time, confirmed" signal a stranger can read at a glance.
const STATUS_COLOR = {
    'Active':        { bg: C.greenL, fg: C.green },
    'Probation':     { bg: C.amberL, fg: C.amberDeep },
    'Notice Period': { bg: C.amberL, fg: C.amberDeep },
    'On Leave':      { bg: C.cyanL,  fg: C.cyan },
    'Terminated':    { bg: C.redL,   fg: C.red },
    'Absconded':     { bg: C.redL,   fg: C.red },
    'Deceased':      { bg: C.sunken, fg: C.muted },
};
const statusBadgeColor = (status) => STATUS_COLOR[status] || { bg: C.sunken, fg: C.muted };

// Matches the Employment Type options in EditEmployeeModal.jsx — a separate field
// from `status` (see STATUS_COLOR above), not one of its values.
const EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Contract', 'Intern', 'Consultant'];

const badgePill = (bg, fg) => ({
    display: 'inline-block', padding: '3px 10px', borderRadius: 99,
    fontSize: '0.72rem', fontWeight: 700, background: bg, color: fg,
});

const menuItemStyle = (color = C.text) => ({
    display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '10px 14px',
    background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 13,
    color, textAlign: 'left', fontWeight: 500, fontFamily: 'inherit',
});

const exportToExcel = async () => {
    const toastId = toast.loading('Generating export...');
    try {
        const response = await api.get('/employees/export', { responseType: 'blob' });
        const url = window.URL.createObjectURL(new Blob([response.data]));
        const link = document.createElement('a');
        link.href = url;
        const today = new Date();
        const dd = String(today.getDate()).padStart(2,'0');
        const mm = String(today.getMonth()+1).padStart(2,'0');
        const yyyy = today.getFullYear();
        link.setAttribute('download', `Employee_Export_${dd}-${mm}-${yyyy}.xlsx`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        toast.success('Exported successfully!', { id: toastId });
    } catch (err) {
        console.error(err);
        toast.error('Export failed. Please try again.', { id: toastId });
    }
};


export default function Employees({ basePath = '/admin/employees' }) {
    const { isMobile } = useBreakpoint();
    const { employees: contextEmployees, updateEmployee, refreshEmployees, loading: contextLoading } = useCompanyData();
    const { user } = useAuth();
    const isAdmin = user?.role === 'admin';
    const navigate = useNavigate();

    // Data States
    const [employees, setEmployees] = useState([]);
    const [drafts, setDrafts] = useState([]);
    const [loading, setLoading] = useState(true);

    // UI States
    const [activeTab, setActiveTab] = useState('active'); // 'active' | 'draft'
    const [expandedRow] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [deptFilter, setDeptFilter] = useState('All');
    const [statusFilter, setStatusFilter] = useState('All');
    const [employmentTypeFilter, setEmploymentTypeFilter] = useState('All');

    // Modal States
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isBulkOpen, setIsBulkOpen] = useState(false);
    const [selectedEmployee, setSelectedEmployee] = useState(null);
    const [statusEmp, setStatusEmp] = useState(null);   // whose status the Admin is changing from the row menu

    // Delete/Restore Flow States
    const [deleteConfirmEmp, setDeleteConfirmEmp] = useState(null);
    const [unpaidNotice, setUnpaidNotice] = useState(null);   // why a leaver cannot be moved yet, once the server says so
    const [restoreConfirmEmp, setRestoreConfirmEmp] = useState(null);
    const [permDeleteEmp, setPermDeleteEmp] = useState(null);
    const [permDeleteInput, setPermDeleteInput] = useState('');

    // View Modal State
    const [drawerEmployee, setDrawerEmployee] = useState(null);
    const [openMenuId, setOpenMenuId] = useState(null);
    const [menuOpenUp, setMenuOpenUp] = useState(false);

    // Initial Fetch (merges context Active EMPs + API Draft EMPs)
    const fetchDrafts = async () => {
        try {
            const res = await api.get('/employees/deleted');
            setDrafts(res.data);
        } catch (error) {
            console.error('Failed to fetch drafts', error);
        }
    };

    useEffect(() => {
        setEmployees(contextEmployees);
        fetchDrafts();
        if (!contextLoading) setLoading(false);
    }, [contextEmployees, contextLoading]);

    // The context snapshot is per-login; re-pull on every visit so a delete or
    // add done on another screen (e.g. the profile view) shows here immediately.
    useEffect(() => { refreshEmployees?.(); /* eslint-disable-line react-hooks/exhaustive-deps */ }, []);

    // Formatters
    const formatDate = (dateStr) => {
        if (!dateStr) return '-';
        return formatCalendarDate(dateStr, { day: '2-digit', month: 'short', year: 'numeric' }, 'en-GB');
    };

    // Filter Logic
    const departments = ['All', ...new Set(employees.map(e => e.department).filter(Boolean))];

    const applyFilters = (source) => source.filter(emp => {
        const term = searchTerm.toLowerCase();
        const matchesSearch = !term ||
            (emp.name && emp.name.toLowerCase().includes(term)) ||
            (emp.employeeId && emp.employeeId.toLowerCase().includes(term)) ||
            (emp.email && emp.email.toLowerCase().includes(term)) ||
            (emp.department && emp.department.toLowerCase().includes(term)) ||
            (emp.phone && emp.phone.includes(term)) ||
            (emp.aadhaarNumber && emp.aadhaarNumber.includes(term));

        const matchesDept = deptFilter === 'All' || emp.department === deptFilter;
        const matchesStatus = statusFilter === 'All' || emp.status === statusFilter;
        const matchesEmploymentType = employmentTypeFilter === 'All' || emp.employmentType === employmentTypeFilter;

        return matchesSearch && matchesDept && matchesStatus && matchesEmploymentType;
    });

    const displayedEmployees = applyFilters(activeTab === 'active' ? employees : drafts);

    // Stats
    const totalCount = employees.length + drafts.length;
    const activeCount = employees.filter(e => e.status === 'Active').length;
    const probationCount = employees.filter(e => e.status === 'Probation').length;
    const draftCount = drafts.length;

    // Handlers
    // Someone who has left and has not been paid for the pay run holding their last working day is not moved: the server
    // answers 409 with why, and the pop-up then offers "Move anyway" (confirmUnpaid) for someone who is not to be paid.
    const closeDraftConfirm = () => { setDeleteConfirmEmp(null); setUnpaidNotice(null); };

    const handleMoveToDraft = async (confirmUnpaid = false) => {
        try {
            await api.delete(`/employees/${deleteConfirmEmp.id}`, confirmUnpaid ? { params: { confirmUnpaid: true } } : undefined);
            toast.success(`${deleteConfirmEmp.name} moved to Draft Box`);
            setEmployees(prev => prev.filter(e => e.id !== deleteConfirmEmp.id));
            fetchDrafts();
            closeDraftConfirm();
        } catch (err) {
            const message = err?.response?.data?.message;
            if (err?.response?.status === 409 && !confirmUnpaid) {
                setUnpaidNotice(message || 'They have not been paid for their last pay run.');
                return;
            }
            toast.error(message || 'Failed to move employee');
            closeDraftConfirm();
        }
    };

    const handleRestore = async () => {
        try {
            await api.put(`/employees/${restoreConfirmEmp.id}/restore`);
            toast.success(`${restoreConfirmEmp.name} restored to active`);
            setDrafts(prev => prev.filter(e => e.id !== restoreConfirmEmp.id));
            // Trigger refetch ideally, but for now force reload to resync Context
            window.location.reload();
        } catch {
            toast.error('Failed to restore');
        } finally {
            setRestoreConfirmEmp(null);
        }
    };

    // Confirm-typing check for permanent delete. BOTH sides must be trimmed: stored
    // names can carry stray whitespace (a real record was saved as "valid pan " with a
    // trailing space), and trimming only the typed input made the comparison impossible
    // to satisfy — "Delete Forever" stayed disabled forever with no explanation.
    // Null-guarded because an employee with no name would otherwise throw here.
    const permDeleteMatches = () =>
        permDeleteInput.trim().toLowerCase() === (permDeleteEmp?.name || '').trim().toLowerCase();

    const handlePermanentDelete = async () => {
        if (!permDeleteMatches()) {
            toast.error('Name does not match');
            return;
        }
        try {
            await api.delete(`/employees/${permDeleteEmp.id}/permanent`);
            toast.success(`Permanently deleted ${permDeleteEmp.name}`);
            setDrafts(prev => prev.filter(e => e.id !== permDeleteEmp.id));
        } catch (error) {
            // Report what actually failed. The old blanket "Access Denied: Requires Admin
            // Role" fallback fired for every non-403 too (500s, network drops), sending
            // people to chase a permissions problem that wasn't there.
            const status = error.response?.status;
            toast.error(
                error.response?.data?.message
                || (status === 403 ? 'Access denied — permanent delete requires the Admin role.'
                    : status === 404 ? 'That employee no longer exists.'
                    : `Permanent delete failed${status ? ` (HTTP ${status})` : ''}. Please try again.`)
            );
        } finally {
            setPermDeleteEmp(null);
            setPermDeleteInput('');
        }
    };

    // Components
    const HighlightText = ({ text, highlight }) => {
        if (!highlight.trim() || !text) return <span>{text}</span>;
        const regex = new RegExp(`(${highlight})`, 'gi');
        const parts = String(text).split(regex);
        return (
            <span>
                {parts.map((part, i) =>
                    regex.test(part) ? <mark key={i} style={{ backgroundColor: C.amberL, padding: 0 }}>{part}</mark> : part
                )}
            </span>
        );
    };

    const InfoCard = ({ title, children }) => (
        <div style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden', boxShadow: '0 1px 4px rgba(27,111,194,0.06)' }}>
            <div style={{ ...LABEL, color: C.blue, padding: '10px 16px', borderBottom: `1px solid ${C.border}`, background: 'var(--color-surface-page)' }}>{title}</div>
            <div style={{ padding: '12px 16px', display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '10px 18px' }}>{children}</div>
        </div>
    );

    const InfoField = ({ label, value, span }) => (
        <div style={span ? { gridColumn: 'span 2' } : undefined}>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</div>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: C.text, marginTop: 2 }}>{value}</div>
        </div>
    );

    const confirmOverlay = { position: 'fixed', inset: 0, background: 'rgba(12,28,54,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1.5rem', backdropFilter: 'blur(2px)' };
    const confirmCard = { background: C.white, borderRadius: 16, padding: '28px 30px', maxWidth: 440, width: '100%', boxShadow: '0 30px 70px rgba(12,28,54,0.3)', textAlign: 'center' };
    const confirmTitle = { fontFamily: fonts.display, fontSize: '1.15rem', fontWeight: 700, color: C.text, letterSpacing: '-0.01em', margin: '12px 0 0' };
    // The card's featured line is usually the employee's name — a fixed 440px
    // wraps long names awkwardly and leaves short names with dead space either
    // side, so size the card to the content instead (clamped to a sane range).
    const confirmCardStyle = (...texts) => {
        const longest = Math.max(0, ...texts.map(t => (t || '').length));
        return { ...confirmCard, maxWidth: Math.max(340, Math.min(640, longest * 9 + 200)) };
    };
    const wrapName = { overflowWrap: 'anywhere', wordBreak: 'break-word' };

    return (
        <div style={{ position: 'relative', margin: '-2rem -2rem -3rem', padding: '2rem 2rem 3rem', minHeight: 'calc(100vh - 52px)', background: C.bg, fontFamily: "'Inter', sans-serif" }}>
            <style>{`
                @keyframes empShimmer { 0%{background-position:100% 0} 100%{background-position:-100% 0} }
                .empRow:hover { background: var(--color-primary-light); }
            `}</style>

            <div style={{ position: 'relative', maxWidth: 1380, margin: '0 auto' }}>

                {/* ── Header ──────────────────────────────────────────────────── */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 99, background: C.blueL, color: C.blue, fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.07em', textTransform: 'uppercase' }}>
                                <Users size={13} /> Employee Directory
                            </span>
                            <span style={{ padding: '4px 12px', borderRadius: 99, fontSize: '0.74rem', fontWeight: 700, background: C.greenL, color: C.green }}>
                                {activeCount} Active
                            </span>
                        </div>
                        <h1 style={{ fontFamily: fonts.display, fontSize: '2rem', fontWeight: 700, color: C.text, letterSpacing: '-0.02em', margin: '12px 0 4px' }}>Employee Management</h1>
                        <p style={{ color: C.muted, fontSize: '0.9rem', margin: 0 }}>Manage workforce · Track compensation · Administer roles</p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button onClick={() => exportToExcel(employees)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.textMid, fontWeight: 600, fontSize: '0.83rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                            <Download size={14} /> Export Excel
                        </button>
                        {isAdmin && (
                            <button onClick={() => setIsBulkOpen(true)}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.textMid, fontWeight: 600, fontSize: '0.83rem', cursor: 'pointer', fontFamily: 'inherit' }}>
                                <Upload size={14} /> Import Excel
                            </button>
                        )}
                        {isAdmin && (
                            <Button variant="cta" onClick={() => setIsAddModalOpen(true)} style={{ padding: '9px 18px', fontSize: '0.85rem' }}>
                                <UserPlus size={15} /> Add Employee
                            </Button>
                        )}
                    </div>
                </div>

                {/* ── Toolbar: search + filters ───────────────────────────────── */}
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', background: C.white, border: `1px solid ${C.border}`, borderRadius: 16, padding: '12px 16px', marginBottom: 16, boxShadow: '0 1px 2px rgba(12,28,54,0.04)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: '8px 12px', flex: '1 1 260px', maxWidth: 420 }}>
                        <Search size={15} color={C.faint} />
                        <input
                            type="text"
                            placeholder="Search across all fields..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: '0.86rem', flex: 1, color: C.text, fontFamily: 'inherit' }}
                        />
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginLeft: 'auto', flexWrap: 'wrap' }}>
                        <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)}
                            style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.text, fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', outline: 'none' }}>
                            {departments.map(d => <option key={d} value={d}>{d === 'All' ? 'All Depts' : d}</option>)}
                        </select>
                        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                            style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.text, fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', outline: 'none' }}>
                            <option value="All">All Status</option>
                            {Object.keys(STATUS_COLOR).map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <select value={employmentTypeFilter} onChange={e => setEmploymentTypeFilter(e.target.value)}
                            style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.white, color: C.text, fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', outline: 'none' }}>
                            <option value="All">All Employment Types</option>
                            {EMPLOYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                        </select>
                    </div>
                </div>

                {/* ── Tabs & stats ────────────────────────────────────────────── */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
                    <div style={{ display: 'inline-flex', gap: 4, background: C.sunken, borderRadius: 12, padding: 4 }}>
                        <button
                            onClick={() => setActiveTab('active')}
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 9, border: 'none', cursor: 'pointer',
                                fontSize: '0.84rem', fontWeight: 700, fontFamily: 'inherit',
                                background: activeTab === 'active' ? C.white : 'transparent',
                                color: activeTab === 'active' ? C.blue : C.muted,
                                boxShadow: activeTab === 'active' ? '0 1px 6px rgba(27,111,194,0.14)' : 'none',
                                transition: 'all .15s ease',
                            }}>
                            <Users size={14} /> Active Employees ({employees.length})
                        </button>
                        <button
                            onClick={() => setActiveTab('draft')}
                            style={{
                                display: 'inline-flex', alignItems: 'center', gap: 7, padding: '8px 16px', borderRadius: 9, border: 'none', cursor: 'pointer',
                                fontSize: '0.84rem', fontWeight: 700, fontFamily: 'inherit',
                                background: activeTab === 'draft' ? C.white : 'transparent',
                                color: activeTab === 'draft' ? C.amberDeep : C.muted,
                                boxShadow: activeTab === 'draft' ? '0 1px 6px rgba(237,123,47,0.16)' : 'none',
                                transition: 'all .15s ease',
                            }}>
                            <Archive size={14} /> Draft Box ({draftCount})
                            {draftCount > 0 && <span style={{ width: 7, height: 7, borderRadius: 99, background: C.amber }} />}
                        </button>
                    </div>
                    <div style={{ display: 'flex', gap: 14, alignItems: 'center', fontSize: '0.82rem', color: C.muted, flexWrap: 'wrap' }}>
                        <span>Total: <b style={{ color: C.text }}>{totalCount}</b></span>
                        <span style={{ width: 1, height: 14, background: C.border }} />
                        <span>Active: <b style={{ color: C.green }}>{activeCount}</b></span>
                        <span style={{ width: 1, height: 14, background: C.border }} />
                        <span>On Probation: <b style={{ color: C.blue }}>{probationCount}</b></span>
                        <span style={{ width: 1, height: 14, background: C.border }} />
                        <span>Draft: <b style={{ color: C.amberDeep }}>{draftCount}</b></span>
                    </div>
                </div>

                {/* ── Directory table ─────────────────────────────────────────── */}
                <div style={{ position: 'relative', background: C.white, border: `1px solid ${C.border}`, borderRadius: 16, overflow: 'hidden', boxShadow: '0 2px 12px rgba(27,111,194,0.06)' }}>
                    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: GRADIENT, zIndex: 1 }} />
                    <div style={{ overflowX: 'auto', width: '100%', paddingBottom: 24 }}>
                        <table style={{ width: '100%', minWidth: 'max-content', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr>
                                    <th style={{ ...cellTh, width: 40 }}></th>
                                    <th style={cellTh}>Emp ID</th>
                                    <th style={cellTh}>Employee</th>
                                    <th style={cellTh}>Department</th>
                                    <th style={cellTh}>Designation</th>
                                    <th style={cellTh}>Work State</th>
                                    <th style={cellTh}>Join Date</th>
                                    <th style={cellTh}>Status</th>
                                    <th style={{ ...cellTh, textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    [1, 2, 3, 4, 5].map(i => (
                                        <tr key={i}>
                                            <td colSpan="9" style={{ padding: '10px 16px', borderBottom: `1px solid ${C.border}` }}>
                                                <div style={{ height: 36, borderRadius: 10, background: 'linear-gradient(90deg,#EEF1F6 25%,#E3E8F2 37%,#EEF1F6 63%)', backgroundSize: '400% 100%', animation: 'empShimmer 1.3s ease infinite' }} />
                                            </td>
                                        </tr>
                                    ))
                                ) : displayedEmployees.length === 0 ? (
                                    <tr>
                                        <td colSpan="9">
                                            <div style={{ textAlign: 'center', padding: '56px 24px' }}>
                                                <span style={{ display: 'inline-flex', width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', background: C.blueL, color: C.blue, marginBottom: 14 }}>
                                                    <SearchX size={26} />
                                                </span>
                                                <h3 style={{ fontFamily: fonts.display, fontSize: '1.05rem', fontWeight: 700, color: C.text, margin: '0 0 4px' }}>
                                                    {activeTab === 'draft' ? 'Draft box is empty' : 'No employees found'}
                                                </h3>
                                                <p style={{ color: C.muted, fontSize: '0.86rem', margin: '0 0 18px' }}>
                                                    {activeTab === 'draft' ? 'Removed employees will appear here for restore or permanent deletion.' : 'Try adjusting your search or add a new employee.'}
                                                </p>
                                                {activeTab === 'active' ? (
                                                    /* One control per action: the Add Employee button lives in the
                                                       page header — point there instead of duplicating it. */
                                                    <p style={{ color: C.muted, fontSize: '0.84rem', margin: 0 }}>
                                                        Use the <strong>Add Employee</strong> button at the top right to create one.
                                                    </p>
                                                ) : (
                                                    <Button variant="ghost" onClick={() => setActiveTab('active')} style={{ padding: '9px 18px', fontSize: '0.84rem' }}>
                                                        <Users size={15} /> View active employees
                                                    </Button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ) : displayedEmployees.map((emp, index) => {
                                    const isExpanded = expandedRow === emp.id;
                                    return (
                                        <React.Fragment key={emp.id}>
                                            {/* Main Row */}
                                            <tr
                                                className="empRow"
                                                style={{ cursor: 'pointer', transition: 'background 0.12s', background: isExpanded ? 'var(--color-primary-light)' : (activeTab === 'draft' ? '#FFFCF5' : 'transparent') }}
                                                onClick={(e) => {
                                                    if (e.target.closest('button')) return;
                                                    setDrawerEmployee(emp);
                                                }}
                                            >
                                                <td style={{ ...cellTd, width: 40, color: C.faint }}>
                                                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                                </td>
                                                <td style={{ ...cellTd, fontFamily: fonts.mono, fontSize: '0.8rem', fontWeight: 600, color: C.muted }}>
                                                    <HighlightText text={emp.employeeId} highlight={searchTerm} />
                                                </td>
                                                <td style={{ ...cellTd, fontWeight: 700, color: C.text }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                                        <div style={{ width: 32, height: 32, borderRadius: 10, flexShrink: 0, background: C.blueL, color: C.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.82rem' }}>
                                                            {emp.name?.charAt(0) || '?'}
                                                        </div>
                                                        <HighlightText text={emp.name} highlight={searchTerm} />
                                                    </div>
                                                </td>
                                                <td style={cellTd}>
                                                    {emp.department
                                                        ? <span style={{ padding: '3px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700, background: C.blueL, color: C.blueStrong }}>{emp.department}</span>
                                                        : '-'}
                                                </td>
                                                <td style={cellTd}>{emp.designation || emp.role || '-'}</td>
                                                <td style={cellTd}>{emp.workState || '-'}</td>
                                                <td style={cellTd}>{formatDate(emp.joinDate)}</td>
                                                <td style={cellTd}>
                                                    {/* Draft Box always displays "Inactive" — the real employment status
                                                        (emp.status) is deliberately preserved untouched underneath so
                                                        Restore brings back the correct status (see EmployeeService
                                                        .softDeleteEmployee); this is presentation only, not a data change. */}
                                                    {activeTab === 'draft'
                                                        ? <span style={badgePill(C.sunken, C.muted)}>Inactive</span>
                                                        : (() => { const c = statusBadgeColor(emp.status); return (
                                                            <span style={badgePill(c.bg, c.fg)}>{emp.status}</span>
                                                        ); })()}
                                                </td>
                                                <td style={{ ...cellTd, textAlign: 'center' }}>
                                                    {activeTab === 'draft' ? (
                                                        isAdmin ? (
                                                            <div style={{ display: 'inline-flex', gap: 4 }}>
                                                                <button title="Restore" onClick={() => setRestoreConfirmEmp(emp)}
                                                                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '6px 8px', borderRadius: 8, color: C.green, display: 'inline-flex' }}
                                                                    onMouseEnter={e => e.currentTarget.style.background = C.greenL}
                                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                    <RotateCcw size={17} />
                                                                </button>
                                                                <button title="Delete Forever" onClick={() => setPermDeleteEmp(emp)}
                                                                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '6px 8px', borderRadius: 8, color: C.red, display: 'inline-flex' }}
                                                                    onMouseEnter={e => e.currentTarget.style.background = C.redL}
                                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                    <Trash2 size={17} />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <span style={{ color: C.faint, fontSize: '0.8rem' }}>—</span>
                                                        )
                                                    ) : (
                                                        <div style={{ position: 'relative', display: 'inline-block' }}>
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    const rect = e.currentTarget.getBoundingClientRect();
                                                                    const spaceBelow = window.innerHeight - rect.bottom;
                                                                    const isNearBottom = displayedEmployees.length > 2 && index >= displayedEmployees.length - 2;
                                                                    setMenuOpenUp(spaceBelow < 200 || isNearBottom);
                                                                    setOpenMenuId(openMenuId === emp.id ? null : emp.id);
                                                                }}
                                                                title="More actions"
                                                                style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '6px 8px', borderRadius: 8, color: C.muted, display: 'inline-flex' }}
                                                                onMouseEnter={e => e.currentTarget.style.background = C.sunken}
                                                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                                                            >
                                                                <MoreVertical size={17} />
                                                            </button>
                                                            {openMenuId === emp.id && (
                                                                <>
                                                                    <div onClick={() => setOpenMenuId(null)} style={{ position: 'fixed', inset: 0, zIndex: 9998 }} />
                                                                    <div style={{
                                                                        position: 'absolute',
                                                                        right: 0,
                                                                        ...(menuOpenUp
                                                                            ? { bottom: '100%', marginBottom: 6, transformOrigin: 'bottom right' }
                                                                            : { top: '100%', marginTop: 4, transformOrigin: 'top right' }),
                                                                        background: C.white,
                                                                        border: `1px solid ${C.border}`,
                                                                        borderRadius: 12,
                                                                        boxShadow: '0 8px 28px rgba(12,28,54,0.16)',
                                                                        minWidth: 190,
                                                                        zIndex: 9999,
                                                                        overflow: 'hidden',
                                                                        textAlign: 'left'
                                                                    }}>
                                                                        <button onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); navigate(`${basePath}/${emp.id}`); }} style={menuItemStyle()}
                                                                            onMouseEnter={e => e.currentTarget.style.background = 'var(--color-primary-light)'}
                                                                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                            <ExternalLink size={15} color={C.blue} />
                                                                            View Full Profile
                                                                        </button>
                                                                        {isAdmin && (
                                                                            <>
                                                                                <button onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); setSelectedEmployee(emp); setIsEditModalOpen(true); }} style={menuItemStyle()}
                                                                                    onMouseEnter={e => e.currentTarget.style.background = 'var(--color-primary-light)'}
                                                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                                    <Pencil size={15} color={C.blue} />
                                                                                    Edit Employee
                                                                                </button>
                                                                                <button onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); setStatusEmp(emp); }} style={menuItemStyle()}
                                                                                    onMouseEnter={e => e.currentTarget.style.background = 'var(--color-primary-light)'}
                                                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                                    <UserCog size={15} color={C.blue} />
                                                                                    Change Status
                                                                                </button>
                                                                                <div style={{ height: 1, background: C.border }} />
                                                                                <button onClick={(e) => { e.stopPropagation(); setOpenMenuId(null); setDeleteConfirmEmp(emp); }} style={menuItemStyle(C.red)}
                                                                                    onMouseEnter={e => e.currentTarget.style.background = C.redL}
                                                                                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                                    <Trash2 size={15} />
                                                                                    Move to Draft
                                                                                </button>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>

                                            {/* Expandable Panel */}
                                            {isExpanded && (
                                                <tr>
                                                    <td colSpan="9" style={{ padding: 0, borderBottom: `1px solid ${C.border}` }}>
                                                        <div style={{ background: C.bg, padding: '18px 20px' }}>
                                                            {activeTab === 'draft' && (
                                                                <div style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 10, background: C.amberL, border: `1px solid ${C.amber}55`, color: 'var(--color-warning-text)', fontSize: '0.82rem' }}>
                                                                    Deleted by: <b>{emp.deletedBy || 'System'}</b> on {formatDate(emp.deletedAt)}
                                                                </div>
                                                            )}

                                                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
                                                                {/* Personal Details */}
                                                                <InfoCard title="Personal Details">
                                                                    <InfoField label="Phone" value={emp.phone || '-'} />
                                                                    <InfoField label="DOB" value={formatDate(emp.dob || emp.dateOfBirth)} />
                                                                    <InfoField label="Gender" value={emp.gender || '-'} />
                                                                    <InfoField label="Blood Group" value={emp.bloodGroup || '-'} />
                                                                </InfoCard>

                                                                {/* Work Details */}
                                                                <InfoCard title="Work Details">
                                                                    <InfoField label="Salary" value={emp.salary ? <span style={{ fontFamily: fonts.mono, fontVariantNumeric: 'tabular-nums' }}>₹{emp.salary.toLocaleString('en-IN')}</span> : '-'} />
                                                                    <InfoField label="Reporting Manager" value={emp.reportingManager || '-'} />
                                                                    <InfoField label="Address" value={emp.address || '-'} span />
                                                                </InfoCard>

                                                                {/* Gov IDs */}
                                                                <InfoCard title="Government IDs">
                                                                    <InfoField label="Aadhar Number" value={emp.aadhaarNumber || '-'} />
                                                                    <InfoField label="PAN Number" value={emp.panNumber || '-'} />
                                                                    <InfoField label="PF Number" value={emp.pfNumber || '-'} />
                                                                    <InfoField label="UAN Number" value={emp.uanNumber || '-'} />
                                                                </InfoCard>

                                                                {/* Bank Details */}
                                                                <InfoCard title="Bank Details">
                                                                    <InfoField label="Bank Name" value={emp.bankName || '-'} />
                                                                    <InfoField label="Account No" value={emp.accountNumber || emp.bankAccount || '-'} />
                                                                    <InfoField label="IFSC Code" value={emp.ifsc || emp.ifscCode || '-'} />
                                                                    <InfoField label="Account Type" value={emp.accountType || 'Savings'} />
                                                                </InfoCard>

                                                                {/* Emergency */}
                                                                <InfoCard title="Emergency">
                                                                    <InfoField label="Contact Name" value={emp.emergencyContactName || (emp.emergencyContact && /^[A-Za-z ]+$/.test(emp.emergencyContact) ? emp.emergencyContact : '-')} />
                                                                    <InfoField label="Relationship" value={emp.relationship || '-'} />
                                                                    <InfoField label="Emergency Phone" value={emp.emergencyContactPhone || (emp.emergencyContact && /^[0-9]+$/.test(emp.emergencyContact) && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(emp.emergencyContact) ? emp.emergencyContact : '-')} span />
                                                                </InfoCard>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* MOUNT MODALS */}

                {/* 1. Delete (Draft) Confirm */}
                {deleteConfirmEmp && (
                    <div style={confirmOverlay}>
                        <div style={confirmCardStyle(deleteConfirmEmp.name)}>
                            <span style={{ display: 'inline-flex', width: 52, height: 52, borderRadius: 99, alignItems: 'center', justifyContent: 'center', background: C.blueL, color: C.blue, fontWeight: 800, fontSize: '1.4rem' }}>
                                {deleteConfirmEmp.name?.trim()?.charAt(0)?.toUpperCase() || <User size={24} />}
                            </span>
                            <h3 style={confirmTitle}>Move to Draft Box?</h3>
                            <p style={{ margin: '10px 0 0', ...wrapName }}>
                                <b style={{ color: C.text, fontSize: '0.95rem' }}>{deleteConfirmEmp.name}</b><br/>
                                <span style={{ color: C.muted, fontSize: '0.8rem' }}>{deleteConfirmEmp.employeeId} · {deleteConfirmEmp.department}</span>
                            </p>
                            <div role={unpaidNotice ? 'alert' : undefined} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, textAlign: 'left', marginTop: 16, padding: '10px 12px', borderRadius: 10, background: unpaidNotice ? C.redL : C.amberL }}>
                                <AlertTriangle size={14} style={{ color: unpaidNotice ? C.red : C.amberDeep, flexShrink: 0, marginTop: 2 }} />
                                <p style={{ margin: 0, color: unpaidNotice ? C.red : 'var(--color-warning-text)', fontSize: '0.82rem', lineHeight: 1.5 }}>
                                    {unpaidNotice
                                        ? unpaidNotice
                                        : "They'll be moved out of the active list — nothing is deleted, and you can restore them anytime from the Draft Box."}
                                </p>
                            </div>
                            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20 }}>
                                <Button variant="ghost" onClick={closeDraftConfirm}>{unpaidNotice ? 'Keep them' : 'Cancel'}</Button>
                                <Button variant="primary" onClick={() => handleMoveToDraft(Boolean(unpaidNotice))} style={{ background: C.red }}>
                                    <Trash2 size={15} /> {unpaidNotice ? 'Move anyway' : 'Move to Draft'}
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* 2. Restore Confirm */}
                {restoreConfirmEmp && (
                    <div style={confirmOverlay}>
                        <div style={confirmCardStyle(restoreConfirmEmp.name)}>
                            <span style={{ display: 'inline-flex', width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', background: C.greenL, color: C.green }}>
                                <RotateCcw size={26} />
                            </span>
                            <h3 style={confirmTitle}>Restore Employee?</h3>
                            <p style={{ marginTop: '1rem', color: C.textMid, fontSize: '0.88rem', lineHeight: 1.5 }}>
                                <b style={{ color: C.text, ...wrapName }}>{restoreConfirmEmp.name}</b> will be restored to Active Employees list along with all records.
                            </p>
                            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20 }}>
                                <Button variant="ghost" onClick={() => setRestoreConfirmEmp(null)}>Cancel</Button>
                                <Button variant="primary" onClick={handleRestore} style={{ background: C.green }}>
                                    <RotateCcw size={15} /> Restore
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* 3. Permanent Delete Confirm */}
                {permDeleteEmp && (
                    <div style={confirmOverlay}>
                        <div style={confirmCardStyle(permDeleteEmp.name)}>
                            <span style={{ display: 'inline-flex', width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', background: C.redL, color: C.red }}>
                                <AlertTriangle size={26} />
                            </span>
                            <h3 style={{ ...confirmTitle, color: C.red }}>Permanent Delete</h3>
                            <p style={{ marginTop: '1rem', color: C.textMid, fontSize: '0.88rem', fontWeight: 600, lineHeight: 1.5 }}>
                                This CANNOT be undone!<br/>
                                Removes their profile, login access, attendance and tax declarations.<br/>
                                <span style={{ fontWeight: 500, fontSize: '0.82rem' }}>
                                    Issued payslips and payroll records are kept for statutory reporting.
                                </span>
                            </p>
                            <div style={{ marginTop: '1.25rem', textAlign: 'left' }}>
                                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: C.textMid }}>Type <i style={wrapName}>{(permDeleteEmp.name || '').trim()}</i> to confirm:</label>
                                <input
                                    value={permDeleteInput}
                                    onChange={(e) => setPermDeleteInput(e.target.value)}
                                    placeholder={(permDeleteEmp.name || '').trim()}
                                    style={{ width: '100%', marginTop: '0.5rem', padding: '0.7rem 0.85rem', border: `1px solid ${C.border}`, borderRadius: 10, fontSize: '0.88rem', color: C.text, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
                                    onFocus={e => { e.target.style.borderColor = C.red; e.target.style.boxShadow = '0 0 0 3px rgba(229,72,77,0.12)'; }}
                                    onBlur={e => { e.target.style.borderColor = C.border; e.target.style.boxShadow = 'none'; }}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20 }}>
                                <Button variant="ghost" onClick={() => { setPermDeleteEmp(null); setPermDeleteInput(''); }}>Cancel</Button>
                                <Button
                                    variant="primary"
                                    onClick={handlePermanentDelete}
                                    disabled={!permDeleteMatches()}
                                    style={{ background: C.red, opacity: permDeleteMatches() ? 1 : 0.5 }}
                                >Delete Forever</Button>
                            </div>
                        </div>
                    </div>
                )}

                {/* View Profile Read-Only Modal */}

                {isEditModalOpen && selectedEmployee && (
                    <EditEmployeeModal
                        isOpen={isEditModalOpen}
                        employee={selectedEmployee}
                        onClose={() => { setIsEditModalOpen(false); setSelectedEmployee(null); }}
                        onUpdate={async (upd) => {
                            // a refused save is thrown to the form, which shows the reason and stays open
                            await updateEmployee(upd.id, upd);
                            setIsEditModalOpen(false);
                            setSelectedEmployee(null);
                        }}
                    />
                )}
                {statusEmp && (
                    <ChangeStatusModal
                        employee={statusEmp}
                        onCancel={() => setStatusEmp(null)}
                        onSave={async (changes) => {
                            // a refused save is thrown to the pop-up, which shows the reason and stays open
                            await updateEmployee(statusEmp.id, changes);
                            toast.success('Employee updated');
                            setStatusEmp(null);
                        }}
                    />
                )}
                {isAddModalOpen && <AddEmployeeWizard isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} onAdd={() => window.location.reload()} />}
                {isBulkOpen && <BulkUploadModal isOpen={isBulkOpen} onClose={() => setIsBulkOpen(false)} onUpload={() => window.location.reload()} />}

                {/* Employee Drawer Context */}
                <EmployeeDrawer
                    isOpen={!!drawerEmployee}
                    onClose={() => setDrawerEmployee(null)}
                    employee={drawerEmployee}
                    basePath={basePath}
                    onEdit={(emp) => { setSelectedEmployee(emp); setIsEditModalOpen(true); }}
                />

            </div>
        </div>
    );
}
