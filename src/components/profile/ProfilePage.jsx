import { formatCalendarDate } from '../../utils/dateTime';
import { wrapText } from '../../utils/textLimits';
import { monthsLabel, probationLabel, dayText } from '../../utils/employmentPeriods';
import { useState, useEffect } from 'react';
import { useBreakpoint } from '../../hooks/useBreakpoint';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { getEmployeeId } from '../../services/signIn';
// QA gap found 2026-08-21: this form had NO validation anywhere — not shared, not
// duplicated/drifted, simply absent — despite CLAUDE.md §11 documenting
// employeeValidation.js as the single source of truth used by the Add/Edit Employee
// forms. Reusing the same live sanitizers here (defense in depth; the backend's
// validateSelfServiceFieldUpdate, added alongside this, remains the final authority).
import {
  NAME_MAX, sanitizeName, sanitizePhone, sanitizeAddress, BLOOD_GROUPS,
  BANK_NAME_MAX, sanitizeBankName, sanitizeBankAccount, sanitizeIfsc,
  validateBankName, validateBankAccount, validateIfsc,
} from '../../utils/employeeValidation';
import { formatINR } from '../../utils/formatINR';
import { requestFieldLabel } from './requestFieldLabel';
import TwoFactorSection from '../security/TwoFactorSection';
import { issuedLabel, saveFile } from '../documents/documentFiles';

// The personal details a manager saves directly from this page. Keep in step with the whitelist in
// EmployeeService.updateOwnProfile: the server ignores anything else, and sending only these keeps a
// legacy value in a field they cannot edit (an old PAN or account number) from blocking the save.
const MANAGER_SAVEABLE = [
  'firstName', 'lastName', 'gender', 'dateOfBirth', 'phone', 'maritalStatus', 'bloodGroup', 'address',
  'emergencyContactName', 'emergencyContactPhone', 'relationship',
];
// Bank details are never saved directly by a manager: a change is a request that an Admin approves.
const BANK_REQUEST_FIELDS = ['bankName', 'bankAccountNumber', 'ifscCode'];
const EMPTY_BANK_DRAFT = { bankName: '', bankAccountNumber: '', ifscCode: '' };

// ── Helpers ───────────────────────────────────────────────────────────────────
const mask = (v, show = 4) =>
  !v ? '—' : '•'.repeat(Math.max(0, String(v).length - show)) + String(v).slice(-show);
const maskAadhaar = (v) => (!v ? '—' : `XXXX XXXX ${String(v).slice(-4)}`);
const maskPan = (v) => (!v ? '—' : `${String(v).slice(0, 3)}XX${String(v).slice(-3)}`);
const fmtDate = (v) => {
  try { return v ? formatCalendarDate(v, { day: '2-digit', month: 'short', year: 'numeric' }, 'en-IN') : '—'; }
  catch { return '—'; }
};
const initials = (n) => (n || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const avatarColor = (name) => {
  const palette = ['#1C3A6E', '#0F766E', '#7C2D12', '#4C1D95', '#831843', 'var(--color-primary-hover)', 'var(--color-warning-text)'];
  const hash = (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return palette[hash % palette.length];
};

// ── Atoms ─────────────────────────────────────────────────────────────────────
const Field = ({ label, value, mono = false }) => (
  <div>
    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{label}</div>
    <div style={{ fontSize: 14, fontWeight: 600, color: value && value !== '—' ? 'var(--color-ink)' : 'var(--color-ink-muted)', fontFamily: mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'inherit' }}>{value || '—'}</div>
  </div>
);

const LockedField = ({ label, value, mono = false }) => (
  <div>
    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>
      {label}
      <span style={{ background: 'var(--color-warning-light)', color: 'var(--color-warning-text)', fontSize: 9, padding: '1px 6px', borderRadius: 4, fontWeight: 700, marginLeft: 6, verticalAlign: 'middle' }}>LOCKED</span>
    </div>
    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-ink-muted)', fontFamily: mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : 'inherit' }}>{value || '—'}</div>
  </div>
);

const SensitiveField = ({ label, value, revealed, onToggle, formatter }) => {
  const masked = !value ? '—' : (formatter ? formatter(value) : mask(value));
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 4 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 600, color: 'var(--color-ink)' }}>
        <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{revealed ? (value || '—') : masked}</span>
        {value && (
          <button onClick={onToggle} style={{ border: 'none', background: revealed ? 'var(--color-warning-light)' : 'var(--color-primary-light)', color: revealed ? 'var(--color-warning-text)' : 'var(--color-primary-hover)', padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
            <span className="material-icons" style={{ fontSize: 12 }}>{revealed ? 'visibility_off' : 'visibility'}</span>
            {revealed ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
    </div>
  );
};

const EditableField = ({ label, value, onChange, type = 'text', sanitize, maxLength, placeholder }) => (
  <div>
    <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 4 }}>{label}</label>
    <input
      type={type}
      value={value || ''}
      maxLength={maxLength}
      placeholder={placeholder}
      onChange={e => onChange(sanitize ? sanitize(e.target.value) : e.target.value)}
      style={{ width: '100%', fontSize: 14, fontWeight: 500, color: 'var(--color-ink)', padding: '9px 12px', border: '1px solid var(--color-hairline)', borderRadius: 8, outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit', background: '#FAFAFA' }}
    />
  </div>
);

const EditableSelect = ({ label, value, onChange, options }) => (
  <div>
    <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 4 }}>{label}</label>
    <select
      value={value || ''}
      onChange={e => onChange(e.target.value)}
      style={{ width: '100%', fontSize: 14, fontWeight: 500, color: 'var(--color-ink)', padding: '9px 12px', border: '1px solid var(--color-hairline)', borderRadius: 8, outline: 'none', background: '#FAFAFA', fontFamily: 'inherit' }}
    >
      <option value="">Select</option>
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  </div>
);

const SectionCard = ({ title, icon, children, cols = 3, action }) => {
  const { isMobile } = useBreakpoint();
  return (
  <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 12, padding: '22px 26px', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #F1F5F9', paddingBottom: 14, marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: '#EEF4FF', color: '#1C3A6E', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span className="material-icons" style={{ fontSize: 17 }}>{icon}</span>
        </div>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'var(--color-ink)' }}>{title}</h3>
      </div>
      {action}
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : `repeat(${cols}, 1fr)`, gap: '18px 28px' }}>{children}</div>
  </div>
  );
};

// ── KYC document upload (Compliance & Banking tab) ─────────────────────────────
// QA gap found 2026-08-21: EmployeeDocumentController's upload/list/download/submit/
// delete API (PAN/Aadhaar/bank-proof/etc. KYC docs, reviewed by HR — CLAUDE.md §5's
// "Document Verification" queue) was fully built with correct ownership scoping and
// file validation, but had no employee-facing UI anywhere in the app at all.
const DOCUMENT_TYPES = [
  { value: 'PAN_CARD', label: 'PAN Card' },
  { value: 'AADHAAR_CARD', label: 'Aadhaar Card' },
  { value: 'BANK_PROOF', label: 'Bank Proof (passbook/cancelled cheque)' },
  { value: 'ADDRESS_PROOF', label: 'Address Proof' },
  { value: 'EDUCATIONAL_CERTIFICATE', label: 'Educational Certificate' },
  { value: 'RELIEVING_LETTER', label: 'Relieving Letter' },
  { value: 'PHOTOGRAPH', label: 'Photograph' },
  { value: 'OTHER', label: 'Other' },
];

function docStatusStyle(status) {
  switch (status) {
    case 'APPROVED': return { bg: 'var(--color-success-light)', txt: 'var(--color-success)' };
    case 'REJECTED': return { bg: 'var(--color-danger-light)', txt: 'var(--color-danger)' };
    case 'SUBMITTED': return { bg: 'var(--color-warning-light)', txt: 'var(--color-warning-text)' };
    default: return { bg: 'var(--color-hairline)', txt: 'var(--color-ink-muted)' }; // DRAFT
  }
}

// ── Profile-update-request status pill (same three-state palette as docStatusStyle
// above — Pending is the only status that isn't Approved/Rejected, so it gets the
// warning treatment, same as SUBMITTED/DRAFT get elsewhere on this page) ──────────
function requestStatusStyle(status) {
  switch (status) {
    case 'Approved': return { bg: 'var(--color-success-light)', txt: 'var(--color-success)' };
    case 'Rejected': return { bg: 'var(--color-danger-light)', txt: 'var(--color-danger)' };
    case 'Replaced': return { bg: 'var(--color-hairline)', txt: 'var(--color-ink-muted)' };
    default: return { bg: 'var(--color-warning-light)', txt: 'var(--color-warning-text)' }; // Pending
  }
}

// ── "My Requests" — read side of the self-service profile-edit flow. The write
// side lives in ProfilePage's own handleSave (POST /employee/profile-update-request);
// this shows what happened to requests already submitted, so a decision doesn't
// silently disappear once the one-time success toast is gone.
function MyRequestsSection({ requests, loading }) {
  return (
    <SectionCard title="My Requests" icon="history" cols={1}>
      {loading ? (
        <div style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading your requests…</div>
      ) : requests.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>No profile change requests submitted yet.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {requests.map(r => {
            const st = requestStatusStyle(r.status);
            return (
              <div key={r.id} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, border: '1px solid var(--color-hairline)', borderRadius: 10, padding: '10px 14px', fontSize: 13 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--color-ink)' }}>
                    {requestFieldLabel(r.fieldName)} <span style={{ fontWeight: 500, color: 'var(--color-ink-muted)' }}>→</span> {r.requestedValue}
                  </div>
                  <div style={{ color: 'var(--color-ink-muted)', marginTop: 2 }}>
                    Submitted {fmtDate(r.requestedAt)}{r.reviewedBy ? ` · Reviewed by ${r.reviewedBy}` : ''}{r.status === 'Replaced' ? ' · Replaced by a newer request' : ''}
                  </div>
                  {r.status !== 'Pending' && r.hrRemarks && (
                    <div style={{ color: st.txt, marginTop: 4 }}>Admin: "{r.hrRemarks}"</div>
                  )}
                </div>
                <span style={{ background: st.bg, color: st.txt, borderRadius: 20, padding: '3px 12px', fontWeight: 700, fontSize: 11.5, flexShrink: 0, whiteSpace: 'nowrap' }}>
                  {r.status}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

function DocumentsSection() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [docType, setDocType] = useState('PAN_CARD');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    setLoading(true);
    api.get('/employee/documents')
      .then(r => setDocs(Array.isArray(r.data?.data) ? r.data.data : []))
      .catch(() => setDocs([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleUpload = async () => {
    if (!file) return toast.error('Choose a file first.');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentType', docType);
      await api.post('/employee/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Document uploaded.');
      setFile(null);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/employee/documents/${id}`);
      toast.success('Document removed.');
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not remove this document.');
    }
  };

  const handleSubmitForReview = async () => {
    setSubmitting(true);
    try {
      await api.post('/employee/documents/submit');
      toast.success('Documents submitted to HR for review.');
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Nothing to submit.');
    } finally {
      setSubmitting(false);
    }
  };

  const hasDrafts = docs.some(d => d.status === 'DRAFT');
  // what HR gave the person is listed apart from what they uploaded themselves
  const own = docs.filter(d => d.status !== 'ISSUED');
  const issued = docs.filter(d => d.status === 'ISSUED');

  return (
    <SectionCard title="KYC Documents" icon="folder_shared" cols={1}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--color-ink-muted)' }}>
          Upload PAN, Aadhaar, bank proof, and other KYC documents here, then submit them to HR for verification.
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ minWidth: 220 }}>
            <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 4 }}>Document Type</label>
            <select
              value={docType}
              onChange={e => setDocType(e.target.value)}
              style={{ width: '100%', fontSize: 14, fontWeight: 500, color: 'var(--color-ink)', padding: '9px 12px', border: '1px solid var(--color-hairline)', borderRadius: 8, outline: 'none', background: '#FAFAFA', fontFamily: 'inherit' }}
            >
              {DOCUMENT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--color-ink-muted)', textTransform: 'uppercase', letterSpacing: '0.07em', display: 'block', marginBottom: 4 }}>File (PDF/JPEG/PNG, max 5MB)</label>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={e => setFile(e.target.files?.[0] || null)} />
          </div>
          <button
            onClick={handleUpload}
            disabled={uploading || !file}
            style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: (uploading || !file) ? 'var(--color-hairline)' : 'var(--color-primary-hover)', color: '#fff', fontWeight: 700, fontSize: 13, cursor: (uploading || !file) ? 'not-allowed' : 'pointer' }}
          >
            {uploading ? 'Uploading…' : 'Upload'}
          </button>
        </div>

        {loading ? (
          <div style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>Loading your documents…</div>
        ) : own.length === 0 ? (
          <p style={{ fontSize: 13, color: 'var(--color-ink-muted)' }}>No documents uploaded yet.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {own.map(d => {
              const st = docStatusStyle(d.status);
              return (
                <div key={d.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, border: '1px solid var(--color-hairline)', borderRadius: 10, padding: '10px 14px', fontSize: 13 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-ink)' }}>
                      {DOCUMENT_TYPES.find(t => t.value === d.documentType)?.label || d.documentType}
                    </div>
                    <div style={{ color: 'var(--color-ink-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {d.originalFilename}
                    </div>
                    {d.status === 'REJECTED' && d.reviewNote && (
                      <div style={{ color: 'var(--color-danger)', marginTop: 2, ...wrapText }}>HR: "{d.reviewNote}"</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                    <span style={{ background: st.bg, color: st.txt, borderRadius: 20, padding: '3px 12px', fontWeight: 700, fontSize: 11.5 }}>
                      {d.status}
                    </span>
                    {(d.status === 'DRAFT' || d.status === 'REJECTED') && (
                      <button onClick={() => handleDelete(d.id)} style={{ background: 'none', border: 'none', color: 'var(--color-danger)', cursor: 'pointer', fontWeight: 700, fontSize: 12.5 }}>
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {own.length > 0 && (
          <button
            onClick={handleSubmitForReview}
            disabled={submitting || !hasDrafts}
            style={{
              alignSelf: 'flex-start', padding: '9px 18px', borderRadius: 8,
              border: '1px solid var(--color-primary-hover)',
              background: !hasDrafts ? 'var(--color-hairline)' : 'var(--color-primary-light)',
              color: !hasDrafts ? 'var(--color-ink-muted)' : 'var(--color-primary-hover)',
              fontWeight: 700, fontSize: 13, cursor: !hasDrafts ? 'not-allowed' : 'pointer',
            }}
          >
            {submitting ? 'Submitting…' : 'Submit documents to HR for review'}
          </button>
        )}
        {issued.length > 0 && (
          <div style={{ borderTop: '1px solid var(--color-hairline)', paddingTop: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-ink)', marginBottom: 6 }}>Documents from HR</div>
            {issued.map(d => (
              <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', fontSize: 13, padding: '6px 0' }}>
                <span style={{ minWidth: 0 }}><strong>{issuedLabel(d.documentType)}</strong> <span style={{ color: 'var(--color-ink-muted)' }}>{d.originalFilename}</span></span>
                <button type="button" onClick={() => saveFile(`/employee/documents/${d.id}/download`, d.originalFilename).catch(() => toast.error('Could not download the document.'))}
                  style={{ background: 'none', border: 'none', color: 'var(--color-primary-hover)', cursor: 'pointer', fontWeight: 700, fontSize: 12.5 }}>
                  Download
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </SectionCard>
  );
}

const Skeleton = () => (
  <div style={{ padding: '24px 32px', maxWidth: 1100, margin: '0 auto' }}>
    <div style={{ height: 110, background: 'var(--color-surface-sunken)', borderRadius: 16, marginBottom: 20, animation: 'pulse 1.5s infinite' }} />
    <div style={{ height: 48, background: 'var(--color-surface-sunken)', borderRadius: 8, marginBottom: 18, animation: 'pulse 1.5s infinite' }} />
    <div style={{ height: 280, background: 'var(--color-surface-sunken)', borderRadius: 12, animation: 'pulse 1.5s infinite' }} />
    <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.5} }`}</style>
  </div>
);

// ── Main Component ────────────────────────────────────────────────────────────
const ProfilePage = ({ roleColor = 'var(--color-primary)', roleName = 'User' }) => {
  const { user } = useAuth();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('personal');
  // Security tab: null until the server says whether two-factor sign-in is switched on at all.
  const [twoFactorAvailable, setTwoFactorAvailable] = useState(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [reveal, setReveal] = useState({ bank: false, pan: false, aadhaar: false });
  const [profileRequests, setProfileRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [bankRequesting, setBankRequesting] = useState(false);
  const [bankDraft, setBankDraft] = useState(EMPTY_BANK_DRAFT);
  const [bankSubmitting, setBankSubmitting] = useState(false);

  // Change Password moved to Settings (single home — see UserSettings.jsx) so there's
  // one password-change implementation, not two independently maintained forms.

  // role comes back lowercase from the JWT ("admin", "hr", "manager", "employee")
  const isEmployee = user?.role === 'employee';
  const isManager = user?.role === 'manager';
  const hasEmployeeRecord = !!user?.employeeId;

  // loadProfile is re-created every render; reload only when the signed-in user changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadProfile(); }, [user]);
  useEffect(() => { loadProfileRequests(); }, [user]);

  // Ownership is enforced server-side (@authz.isSelf), but the endpoint still requires
  // the caller's own employeeId as a query param — same lookup UserSettings.jsx's
  // handleDownloadData uses for the same reason.
  const loadProfileRequests = async () => {
    const employeeId = getEmployeeId();
    if (!employeeId) return;
    setLoadingRequests(true);
    try {
      // GET /employee/profile-update-requests returns a plain array, NOT an
      // ApiResponse-wrapped body like most other endpoints in this codebase —
      // access res.data directly, not res.data.data.
      const res = await api.get('/employee/profile-update-requests', { params: { employeeId } });
      setProfileRequests(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error('Failed to load profile update requests', e);
      setProfileRequests([]);
    } finally {
      setLoadingRequests(false);
    }
  };

  const loadProfile = async () => {
    try {
      if (user?.employeeId) {
        const res = await api.get(`/employees/profile/${user.employeeId}`);
        setProfile(res.data);
        setDraft(res.data);
      }
    } catch (e) {
      console.error('Profile load failed', e);
    } finally {
      setLoading(false);
    }
  };

  const switchTab = (id) => {
    setActiveTab(id);
    setEditing(false);
    setBankRequesting(false);
    setBankDraft(EMPTY_BANK_DRAFT);
    if (profile) setDraft({ ...profile });
  };

  const set = (field) => (val) => setDraft(d => ({ ...d, [field]: val }));

  const handleSave = async () => {
    // System accounts (admin/HR/manager logins seeded without an Employee
    // record — no employeeId at all) have no `profile` to PUT to. Without this
    // guard, `profile.id` below throws a client-side TypeError on a null
    // `profile` before any request is even sent, surfacing as a misleading
    // "Update failed. Please try again." with no explanation.
    if (!isEmployee && !profile) {
      toast.error("This account isn't linked to an employee record, so personal details can't be saved here. Contact IT/HR to link one.", { duration: 8000 });
      return;
    }
    setSaving(true);
    try {
      if (isEmployee) {
        const changed = Object.entries(draft).filter(
          ([k, v]) => profile && String(v ?? '') !== String(profile[k] ?? '') && k !== 'id'
        );
        if (changed.length === 0) { toast('No changes to submit'); setSaving(false); return; }
        for (const [field, newValue] of changed) {
          // Body must match EmployeeSelfServiceController: currentValue/requestedValue
          // (sending oldValue/newValue makes requestedValue null → 400).
          await api.post('/employee/profile-update-request', {
            employeeId: profile.employeeId,
            fieldName: field,
            currentValue: String(profile[field] ?? ''),
            requestedValue: String(newValue ?? ''),
            reason: 'Self-service profile update request',
          });
        }
        toast.success('Change request submitted — Admin will review and approve');
        // Refresh "My Requests" so the freshly-submitted request shows up immediately
        // as Pending, rather than only being visible via the one-time toast above.
        loadProfileRequests();
      } else {
        // A manager's save carries only the personal details they may change (MANAGER_SAVEABLE);
        // Admin's carries the whole record.
        const body = isManager
          ? Object.fromEntries(MANAGER_SAVEABLE.filter(k => k in draft).map(k => [k, draft[k]]))
          : draft;
        const res = await api.put(`/employees/${profile.id}`, body);
        const updatedData = res.data || draft;
        setProfile(updatedData);
        setDraft(updatedData);
        toast.success('Profile updated');
        window.dispatchEvent(new CustomEvent('employee-updated', { detail: updatedData }));
        try {
          localStorage.setItem('ofps_employee_updated', Date.now().toString());
        } catch {
          /* ignore storage error */
        }
      }
      setEditing(false);
    } catch (e) {
      // A 403 here is a real, permanent authorization failure, not a transient one —
      // the old generic message read as "try again," inviting a retry that could never
      // succeed. Found 2026-08-21 alongside the fix that gave MANAGER a real (self-only)
      // path through this same PUT, which is what made a 403 here reachable at all for a
      // legitimate user rather than only ever hitting HR/ADMIN who were already allowed.
      toast.error(e.response?.data?.message || (e.response?.status === 403
        ? 'You do not have permission to save this change.'
        : 'Update failed. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const setBank = (field) => (val) => setBankDraft(d => ({ ...d, [field]: val }));

  const cancelBankRequest = () => {
    setBankRequesting(false);
    setBankDraft(EMPTY_BANK_DRAFT);
  };

  // What is waiting for Admin, newest first, so the form can say so and a blank field can keep it.
  const waitingBank = {};
  profileRequests.forEach(r => {
    if (r.status === 'Pending' && BANK_REQUEST_FIELDS.includes(r.fieldName) && !(r.fieldName in waitingBank)) {
      waitingBank[r.fieldName] = r.requestedValue;
    }
  });
  const bankChangeWaiting = Object.keys(waitingBank).length > 0;

  // Bank details are not saved from this page. A change goes to the Admin approval queue, all three fields as one request that
  // is approved or rejected as a whole, and it replaces one already waiting. The current details stay in use until approval.
  const handleBankRequest = async () => {
    const problem = [
      validateBankName(bankDraft.bankName, { required: false }),
      validateBankAccount(bankDraft.bankAccountNumber, { required: false }),
      validateIfsc(bankDraft.ifscCode, { required: false }),
    ].find(Boolean);
    if (problem) { toast.error(problem); return; }

    const typed = BANK_REQUEST_FIELDS
      .map(field => [field, String(bankDraft[field] ?? '').trim()])
      .filter(([, value]) => value !== '');
    const changesSomething = typed.some(([field, value]) => value !== String(waitingBank[field] ?? profile[field] ?? ''));
    if (!changesSomething) { toast('No changes to submit'); return; }

    setBankSubmitting(true);
    try {
      const res = await api.post('/employee/bank-change-request', {
        employeeId: profile.employeeId,
        ...Object.fromEntries(typed),
        reason: 'Bank detail change requested from My Profile',
      });
      toast.success(res?.data?.message || 'Bank detail change submitted — Admin will review and approve');
      cancelBankRequest();
      loadProfileRequests();
    } catch (e) {
      toast.error(e.response?.data?.message || e.response?.data?.error || 'Could not submit the request. Please try again.');
    } finally {
      setBankSubmitting(false);
    }
  };

  if (loading) return <Skeleton />;

  const p = profile || {};
  const canRequestBankChange = hasEmployeeRecord && !!profile;
  const displayName = p.name || user?.username || 'User';
  const bgColor = avatarColor(displayName);

  const tabs = [
    { id: 'personal',    label: 'Personal',              icon: 'person' },
    ...(hasEmployeeRecord ? [
      { id: 'employment', label: 'Employment',            icon: 'work' },
      { id: 'compliance', label: 'Compliance & Banking',  icon: 'verified_user' },
    ] : []),
    // Admin / HR / Manager only. Employees keep the same controls under Settings (UserSettings.jsx);
    // until this tab existed, these three roles — who can run payroll and see everyone's salary and
    // bank details — had no screen at all from which to turn two-factor sign-in on.
    ...(!isEmployee ? [{ id: 'security', label: 'Security', icon: 'security' }] : []),
  ];

  const editAction = editing ? (
    <div style={{ display: 'flex', gap: 8 }}>
      <button
        onClick={() => { setEditing(false); setDraft(profile ? { ...profile } : {}); }}
        style={{ padding: '6px 14px', border: '1px solid var(--color-hairline)', borderRadius: 7, background: 'var(--color-surface)', color: 'var(--color-ink-muted)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
      >
        Cancel
      </button>
      <button
        onClick={handleSave}
        disabled={saving}
        style={{ padding: '6px 18px', border: 'none', borderRadius: 7, background: roleColor, color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', opacity: saving ? 0.7 : 1 }}
      >
        {saving ? 'Saving...' : isEmployee ? 'Submit Request' : 'Save Changes'}
      </button>
    </div>
  ) : !isEmployee && !profile ? (
    <span
      title="This account isn't linked to an employee record, so personal details can't be edited here."
      style={{ padding: '6px 14px', borderRadius: 7, background: 'var(--color-surface-sunken)', color: 'var(--color-ink-muted)', fontWeight: 600, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6, cursor: 'help' }}
    >
      <span className="material-icons" style={{ fontSize: 14 }}>info</span>
      Not linked to an employee record
    </span>
  ) : (
    <button
      onClick={() => setEditing(true)}
      style={{ padding: '6px 16px', border: `1px solid ${roleColor}`, borderRadius: 7, background: 'var(--color-surface)', color: roleColor, fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
    >
      <span className="material-icons" style={{ fontSize: 14 }}>{isEmployee ? 'send' : 'edit'}</span>
      {isEmployee ? 'Request Change' : 'Edit'}
    </button>
  );

  const bankAction = !canRequestBankChange ? undefined : bankRequesting ? (
    <div style={{ display: 'flex', gap: 8 }}>
      <button
        onClick={cancelBankRequest}
        style={{ padding: '6px 14px', border: '1px solid var(--color-hairline)', borderRadius: 7, background: 'var(--color-surface)', color: 'var(--color-ink-muted)', fontWeight: 600, fontSize: 13, cursor: 'pointer' }}
      >
        Cancel
      </button>
      <button
        onClick={handleBankRequest}
        disabled={bankSubmitting}
        style={{ padding: '6px 18px', border: 'none', borderRadius: 7, background: roleColor, color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer', opacity: bankSubmitting ? 0.7 : 1 }}
      >
        {bankSubmitting ? 'Submitting...' : 'Submit Request'}
      </button>
    </div>
  ) : (
    <button
      onClick={() => setBankRequesting(true)}
      style={{ padding: '6px 16px', border: `1px solid ${roleColor}`, borderRadius: 7, background: 'var(--color-surface)', color: roleColor, fontWeight: 700, fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
    >
      <span className="material-icons" style={{ fontSize: 14 }}>send</span>
      Request bank change
    </button>
  );

  return (
    // surface-light: light-first design (white cards, #FAFAFA inputs); reset ink/
    // surface tokens so text + placeholders stay readable inside the dark admin world.
    <div className="surface-light" style={{ padding: '24px 32px', maxWidth: 1100, margin: '0 auto', fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }}>

      {/* ── Header card ── */}
      <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-hairline)', borderRadius: 16, padding: '24px 28px', marginBottom: 18, boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <div style={{ width: 72, height: 72, flexShrink: 0, borderRadius: 14, background: `linear-gradient(135deg, ${bgColor} 0%, ${bgColor}cc 100%)`, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 800, letterSpacing: '-0.02em', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
            {initials(displayName)}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--color-ink)', letterSpacing: '-0.02em' }}>{displayName}</h1>
              <span style={{ padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: `${roleColor}18`, color: roleColor, border: `1px solid ${roleColor}35`, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {roleName}
              </span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--color-ink-muted)', fontWeight: 500, marginBottom: 6 }}>
              {p.designation ? `${p.designation} · ` : ''}{p.department || user?.email}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12, color: 'var(--color-ink-muted)' }}>
              {p.employeeId && (
                <span><span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom', marginRight: 4 }}>badge</span>{p.employeeId}</span>
              )}
              <span><span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom', marginRight: 4 }}>mail</span>{user?.email || p.email}</span>
              {p.workState && (
                <span><span className="material-icons" style={{ fontSize: 13, verticalAlign: 'text-bottom', marginRight: 4 }}>location_on</span>{p.workState}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Tab bar ── */}
      <div style={{ display: 'flex', marginBottom: 18, borderBottom: '1px solid var(--color-hairline)' }}>
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => switchTab(t.id)}
            style={{
              padding: '12px 20px', background: 'transparent', border: 'none', cursor: 'pointer',
              fontSize: 13, fontWeight: activeTab === t.id ? 700 : 600,
              color: activeTab === t.id ? roleColor : 'var(--color-ink-muted)',
              borderBottom: activeTab === t.id ? `2px solid ${roleColor}` : '2px solid transparent',
              marginBottom: -1, display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <span className="material-icons" style={{ fontSize: 16 }}>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab content ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Personal */}
        {activeTab === 'personal' && (
          <>
            {isEmployee && editing && (
              <div style={{ background: 'var(--color-warning-light)', border: '1px solid #FDE68A', borderRadius: 10, padding: '12px 18px', fontSize: 13, color: 'var(--color-warning-text)', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="material-icons" style={{ fontSize: 16 }}>info</span>
                Changes will be submitted for Admin approval before taking effect.
              </div>
            )}

            <SectionCard title="Personal Details" icon="person" cols={3} action={editAction}>
              {editing ? (
                <>
                  <EditableField label="First Name" value={draft.firstName} onChange={set('firstName')} sanitize={sanitizeName} maxLength={NAME_MAX} />
                  <EditableField label="Last Name" value={draft.lastName} onChange={set('lastName')} sanitize={sanitizeName} maxLength={NAME_MAX} />
                  <EditableSelect label="Gender" value={draft.gender} onChange={set('gender')} options={['Male', 'Female', 'Other']} />
                  <EditableField label="Date of Birth" value={draft.dateOfBirth} onChange={set('dateOfBirth')} type="date" />
                  <EditableField label="Phone" value={draft.phone} onChange={set('phone')} sanitize={sanitizePhone} maxLength={10} />
                  <EditableSelect label="Marital Status" value={draft.maritalStatus} onChange={set('maritalStatus')} options={['Single', 'Married', 'Divorced', 'Widowed']} />
                  <EditableSelect label="Blood Group" value={draft.bloodGroup} onChange={set('bloodGroup')} options={BLOOD_GROUPS} />
                  <div style={{ gridColumn: '1 / -1' }}>
                    <EditableField label="Address" value={draft.address} onChange={set('address')} sanitize={sanitizeAddress} />
                  </div>
                </>
              ) : (
                <>
                  <Field label="First Name" value={p.firstName || p.name} />
                  <Field label="Last Name" value={p.lastName} />
                  <Field label="Gender" value={p.gender} />
                  <Field label="Date of Birth" value={fmtDate(p.dateOfBirth)} />
                  <Field label="Phone" value={p.phone} />
                  <Field label="Marital Status" value={p.maritalStatus} />
                  <Field label="Blood Group" value={p.bloodGroup} />
                  <div style={{ gridColumn: '1 / -1' }}><Field label="Address" value={p.address} /></div>
                </>
              )}
            </SectionCard>

            <SectionCard title="Emergency Contact" icon="emergency" cols={3}>
              {editing ? (
                <>
                  <EditableField label="Contact Name" value={draft.emergencyContactName} onChange={set('emergencyContactName')} sanitize={sanitizeName} maxLength={NAME_MAX} />
                  <EditableField label="Contact Phone" value={draft.emergencyContactPhone || (draft.emergencyContact && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(draft.emergencyContact) ? draft.emergencyContact : '')} onChange={set('emergencyContactPhone')} sanitize={sanitizePhone} maxLength={10} />
                  <EditableField label="Relationship" value={draft.relationship} onChange={set('relationship')} />
                </>
              ) : (
                <>
                  <Field label="Contact Name" value={p.emergencyContactName} />
                  <Field label="Contact Phone" value={p.emergencyContactPhone || (p.emergencyContact && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(p.emergencyContact) ? p.emergencyContact : '')} />
                  <Field label="Relationship" value={p.relationship} />
                </>
              )}
            </SectionCard>

            <MyRequestsSection requests={profileRequests} loading={loadingRequests} />
          </>
        )}

        {/* Employment */}
        {activeTab === 'employment' && (
          <SectionCard title="Employment Details" icon="work" cols={3}>
            <LockedField label="Employee ID" value={p.employeeId} mono />
            <LockedField label="Email" value={p.email || user?.email} />
            <Field label="Designation" value={p.designation || p.role} />
            <Field label="Department" value={p.department} />
            <Field label="Employment Type" value={p.employmentType} />
            <Field label="Date of Joining" value={fmtDate(p.joinDate)} />
            {p.internshipMonths != null && (
              <Field label="Internship" value={`${monthsLabel(p.internshipMonths)}${p.internshipEndDate ? ` · ends ${dayText(p.internshipEndDate)}` : ''}`} />
            )}
            {p.probationMonths != null && <Field label="Probation Period" value={probationLabel(p.probationMonths)} />}
            <Field label="Probation End Date" value={p.probationEndDate ? fmtDate(p.probationEndDate) : (p.internshipMonths != null ? 'Not recorded' : fmtDate(p.probationEndDate))} />
            <Field label="Status" value={p.status || 'Active'} />
            <Field label="Reporting Manager" value={p.reportingManager} />
            <Field label="Work State" value={p.workState} />
            <Field label="Work Location" value={p.workLocation} />
            <Field label="Nationality" value={p.nationality} />
            <Field label="Tax Regime" value={p.taxRegime || 'New'} />
          </SectionCard>
        )}

        {/* Compensation — read-only: shown so the employee can see what admin/HR already
            see for their record, but changes to pay figures go through payroll, not this
            self-service form (same reasoning as the Compliance tab below). */}
        {activeTab === 'employment' && (
          <SectionCard title="Compensation" icon="payments" cols={3}>
            <Field label="Monthly Gross Salary" value={p.salary != null ? formatINR(p.salary) : null} />
            <Field label="Annual CTC" value={p.annualCtc != null ? formatINR(p.annualCtc) : null} />
            <Field label="Variable Pay %" value={p.variablePayPct != null ? `${p.variablePayPct}%` : null} />
          </SectionCard>
        )}

        {/* Compliance */}
        {activeTab === 'compliance' && (
          <>
            <SectionCard title="Statutory IDs" icon="verified_user" cols={2}>
              <SensitiveField
                label="Aadhaar Number"
                value={p.aadhaarNumber}
                revealed={reveal.aadhaar}
                onToggle={() => setReveal(r => ({ ...r, aadhaar: !r.aadhaar }))}
                formatter={maskAadhaar}
              />
              <SensitiveField
                label="PAN Number"
                value={p.panNumber}
                revealed={reveal.pan}
                onToggle={() => setReveal(r => ({ ...r, pan: !r.pan }))}
                formatter={maskPan}
              />
              <Field label="UAN" value={p.uan} mono />
              <Field label="PF Account Number" value={p.pfNumber} mono />
              <Field label="ESI Number" value={p.esiNumber || 'Not Applicable'} mono />
            </SectionCard>

            <SectionCard title="Bank Details" icon="account_balance" cols={2} action={bankAction}>
              {bankRequesting ? (
                <>
                  <div style={{ gridColumn: '1 / -1', background: 'var(--color-warning-light)', border: '1px solid #FDE68A', borderRadius: 10, padding: '12px 18px', fontSize: 13, color: 'var(--color-warning-text)', display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="material-icons" style={{ fontSize: 16 }}>info</span>
                    {bankChangeWaiting
                      ? 'A change is already waiting for Admin. What you send now replaces it, and a field left blank keeps what you asked for before. Your current bank details stay in use until approval.'
                      : 'Leave a field blank to keep it as it is. Your current bank details stay in use until an Admin approves the change.'}
                  </div>
                  <EditableField label="Bank Name" value={bankDraft.bankName} onChange={setBank('bankName')} sanitize={sanitizeBankName} maxLength={BANK_NAME_MAX} placeholder={p.bankName || ''} />
                  <EditableField label="Account Number" value={bankDraft.bankAccountNumber} onChange={setBank('bankAccountNumber')} sanitize={sanitizeBankAccount} maxLength={18} placeholder={p.bankAccountNumber ? mask(p.bankAccountNumber, 4) : ''} />
                  <EditableField label="IFSC Code" value={bankDraft.ifscCode} onChange={setBank('ifscCode')} sanitize={sanitizeIfsc} maxLength={11} placeholder={p.ifscCode || ''} />
                  <Field label="Account Type" value={p.accountType || 'Savings'} />
                </>
              ) : (
                <>
                  <Field label="Bank Name" value={p.bankName} />
                  <SensitiveField
                    label="Account Number"
                    value={p.bankAccountNumber}
                    revealed={reveal.bank}
                    onToggle={() => setReveal(r => ({ ...r, bank: !r.bank }))}
                    formatter={(v) => mask(v, 4)}
                  />
                  <Field label="IFSC Code" value={p.ifscCode} mono />
                  <Field label="Account Type" value={p.accountType || 'Savings'} />
                </>
              )}
            </SectionCard>

            <div style={{ background: 'var(--color-warning-light)', border: '1px solid #FDE68A', borderRadius: 10, padding: '14px 18px', fontSize: 13, color: 'var(--color-warning-text)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="material-icons" style={{ fontSize: 16 }}>info</span>
              {/* Was: "go to the Personal tab and use the edit / request change option" —
                  the Personal tab has never had PAN/Aadhaar/bank fields (found 2026-08-21),
                  so that instruction sent employees to a dead end. Corrected to what's
                  actually true today: these fields aren't self-editable at all. */}
              {canRequestBankChange
                ? 'To change your bank account, use Request bank change above: an Admin approves it, and your current details stay in use until then. PAN, Aadhaar, UAN, PF and ESI numbers cannot be changed from this page; contact Admin.'
                : 'Compliance and bank details cannot be changed from this page. Contact HR directly to update them.'}
            </div>

            {canRequestBankChange && <MyRequestsSection requests={profileRequests} loading={loadingRequests} />}

            {/* KYC self-upload feeds the HR-owned Document Verification review queue (CLAUDE.md §5). */}
            {hasEmployeeRecord && <DocumentsSection />}
          </>
        )}

        {/* Security — Admin / HR / Manager (see the tabs list above) */}
        {activeTab === 'security' && !isEmployee && (
          <>
            <SectionCard title="Two-Factor Authentication" icon="security" cols={1}>
              <TwoFactorSection onAvailability={setTwoFactorAvailable} />
            </SectionCard>

            {/* The recommendation only makes sense while two-factor sign-in can actually be turned on. */}
            {twoFactorAvailable === true && (
            <div style={{ background: 'var(--color-warning-light)', border: '1px solid #FDE68A', borderRadius: 10, padding: '14px 18px', fontSize: 13, color: 'var(--color-warning-text)', display: 'flex', alignItems: 'flex-start', gap: 10, lineHeight: 1.5 }}>
              <span className="material-icons" style={{ fontSize: 16, marginTop: 1 }}>info</span>
              <span>
                Recommended for every account that can run payroll or see salary and bank details: a stolen
                password alone is then not enough to sign in. When you turn it on you are shown backup codes
                once — keep them somewhere safe. Without your authenticator app or a backup code you cannot
                sign in.
              </span>
            </div>
            )}
          </>
        )}

      </div>
    </div>
  );
};

export default ProfilePage;
