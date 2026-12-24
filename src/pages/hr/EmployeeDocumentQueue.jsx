import NoteField from '../../components/common/NoteField';
import { wrapText } from '../../utils/textLimits';
import { useState, useEffect, useCallback } from 'react';
import { motion as Motion } from 'framer-motion';
import { FileCheck, Download } from 'lucide-react';
import api from '../../services/api';
import { toast } from 'sonner';
import { formatDateTimeIST } from '../../utils/dateTime';

const C = {
  green: 'var(--color-success)', greenL: 'var(--color-success-light)',
  red: 'var(--color-danger)', redL: 'var(--color-danger-light)',
  amberL: 'var(--color-warning-light)',
  text: 'var(--color-ink)', muted: 'var(--color-ink-muted)', faint: 'var(--color-ink-muted)',
  border: 'var(--color-hairline)', bg: '#f1f5f9', white: '#ffffff',
};

// Backend lifecycle is DRAFT -> SUBMITTED -> APPROVED/REJECTED; there is no "PENDING"
// status value. HR thinks of SUBMITTED as "pending my review", so the tab label reads
// "Pending" while the value sent to the API (and matched against doc.status) is SUBMITTED.
const STATUS_TABS = ['SUBMITTED', 'APPROVED', 'REJECTED', 'all'];
const STATUS_LABELS = { SUBMITTED: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected', all: 'All' };
const STATUS_COLORS = {
  SUBMITTED: { bg: C.amberL, text: 'var(--color-warning-text)' },
  APPROVED: { bg: C.greenL, text: C.green },
  REJECTED: { bg: C.redL, text: C.red },
};

const fmtDate = (d) => formatDateTimeIST(d) || '—';   // IST with the zone written out, never the device zone (HR-TAX-001)
const fmtSize = (bytes) => {
  if (bytes == null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
// Mirrors the backend's own friendlyType() in HrEmployeeDocumentController — the
// raw JSON field is still the enum string (e.g. "PAN_CARD"); friendlify client-side.
const friendlyType = (t) => t ? t.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ') : 'Document';

export default function EmployeeDocumentQueue() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('SUBMITTED');
  const [active, setActive] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/hr/employee-documents', { params: { status: statusFilter } });
      setDocs(Array.isArray(data?.data) ? data.data : []);
    } catch {
      setDocs([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  const openDoc = (d) => { setActive(d); setNote(''); };

  const download = async (doc) => {
    setDownloading(true);
    try {
      const res = await api.get(`/hr/employee-documents/${doc.id}/download`, { responseType: 'blob' });
      const href = URL.createObjectURL(new Blob([res.data], { type: doc.contentType || 'application/octet-stream' }));
      const a = document.createElement('a'); a.href = href;
      a.setAttribute('download', doc.originalFilename || `document-${doc.id}`);
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(href);
    } catch {
      toast.error('Could not download this file.');
    } finally {
      setDownloading(false);
    }
  };

  const decide = async (decision) => {
    if (!active) return;
    if (decision === 'reject' && !note.trim()) {
      toast.error('A rejection reason is required.');
      return;
    }
    setBusy(true);
    try {
      const body = decision === 'approve' ? { note: note.trim() || undefined } : { reason: note.trim() };
      await api.post(`/hr/employee-documents/${active.id}/${decision}`, body);
      toast.success(decision === 'approve' ? 'Document verified.' : 'Document rejected.');
      setActive(null);
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not record the decision.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: '28px 28px 40px', background: C.bg, minHeight: '100vh' }}>
      <Motion.div
        initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.38 }}
        style={{ marginBottom: 20 }}
      >
        <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: C.text }}>Employee Document Verification</h1>
        <p style={{ margin: '4px 0 0', color: C.muted, fontSize: '0.87rem' }}>
          Review KYC documents uploaded by employees
        </p>
      </Motion.div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {STATUS_TABS.map((s) => (
          <button key={s} onClick={() => setStatusFilter(s)}
            style={{
              padding: '7px 16px', borderRadius: 20, border: '1px solid',
              borderColor: statusFilter === s ? C.text : C.border,
              background: statusFilter === s ? C.text : C.white,
              color: statusFilter === s ? '#fff' : C.muted,
              fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
            }}>
            {STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ color: C.muted }}>Loading…</div>
      ) : docs.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '72px 24px', background: C.white, borderRadius: 16, border: `1px solid ${C.border}` }}>
          <FileCheck size={40} style={{ color: 'var(--color-hairline)', marginBottom: 16 }} />
          <h3 style={{ color: C.text, margin: '0 0 8px' }}>Nothing here</h3>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {docs.map((d) => {
            const c = STATUS_COLORS[d.status] || STATUS_COLORS.SUBMITTED;
            return (
              <div key={d.id} onClick={() => openDoc(d)}
                style={{
                  background: C.white, border: `1px solid ${C.border}`, borderRadius: 12,
                  padding: '14px 18px', cursor: 'pointer', display: 'flex',
                  justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                }}>
                <div>
                  <div style={{ fontWeight: 600, color: C.text }}>
                    {d.employeeName} ({d.employeeId}) — {friendlyType(d.documentType)}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: C.faint, marginTop: 2 }}>
                    {d.originalFilename}{d.fileSizeBytes != null ? ` (${fmtSize(d.fileSizeBytes)})` : ''} · {fmtDate(d.createdAt)}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button onClick={(e) => { e.stopPropagation(); download(d); }} disabled={downloading}
                    title="Download"
                    style={{ border: `1px solid ${C.border}`, background: '#fff', borderRadius: 8, padding: '6px 10px',
                             cursor: downloading ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                             color: C.text, fontSize: '0.75rem', fontWeight: 600 }}>
                    <Download size={13} /> Download
                  </button>
                  <span style={{ background: c.bg, color: c.text, padding: '4px 12px', borderRadius: 20, fontSize: '0.72rem', fontWeight: 700 }}>
                    {d.status}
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
          <div style={{ background: '#fff', borderRadius: 16, padding: 28, width: '100%', maxWidth: 480,
                        maxHeight: '85vh', overflowY: 'auto', overflowX: 'hidden', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                  {active.employeeName} ({active.employeeId})
                </h3>
                <div style={{ fontSize: '0.78rem', color: C.faint, marginTop: 4 }}>
                  {friendlyType(active.documentType)}
                </div>
              </div>
              <button onClick={() => setActive(null)}
                style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.2rem', color: C.muted }}>×</button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14, padding: '10px 12px', background: C.bg, borderRadius: 8, fontSize: '0.87rem', color: C.text }}>
              <span>{active.originalFilename}{active.fileSizeBytes != null ? ` · ${fmtSize(active.fileSizeBytes)}` : ''}</span>
              <button onClick={() => download(active)} disabled={downloading}
                style={{ border: `1px solid ${C.border}`, background: '#fff', borderRadius: 8, padding: '6px 10px',
                         cursor: downloading ? 'wait' : 'pointer', display: 'flex', alignItems: 'center', gap: 6,
                         color: C.text, fontSize: '0.75rem', fontWeight: 700 }}>
                <Download size={13} /> Download
              </button>
            </div>

            {active.status === 'SUBMITTED' ? (
              <>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: C.text, marginBottom: 4 }}>
                  Note or rejection reason
                </label>
                <NoteField value={note} onChange={setNote} aria-label="Note or rejection reason"
                  placeholder="Optional when approving; required when rejecting"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 8,
                           border: `1px solid ${C.border}`, fontSize: '0.87rem', resize: 'vertical',
                           fontFamily: 'inherit', outline: 'none' }} />
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button onClick={() => decide('reject')} disabled={busy || !note.trim()}
                    style={{ padding: '9px 18px', borderRadius: 8, border: `1px solid ${C.red}`, background: '#fff',
                             color: C.red, fontWeight: 700, fontSize: '0.83rem',
                             cursor: (busy || !note.trim()) ? 'not-allowed' : 'pointer', opacity: (busy || !note.trim()) ? 0.6 : 1 }}>
                    Reject
                  </button>
                  <button onClick={() => decide('approve')} disabled={busy}
                    style={{ padding: '9px 18px', borderRadius: 8, border: 'none', background: C.green, color: '#fff',
                             fontWeight: 700, fontSize: '0.83rem', cursor: busy ? 'wait' : 'pointer' }}>
                    Approve
                  </button>
                </div>
              </>
            ) : (
              <div style={{ fontSize: '0.83rem', color: C.muted }}>
                {active.status === 'APPROVED' ? 'Approved' : active.status === 'REJECTED' ? 'Rejected' : active.status}
                {active.reviewedBy ? ` by ${active.reviewedBy}` : ''}{active.reviewedAt ? ` on ${fmtDate(active.reviewedAt)}` : ''}.
                {active.reviewNote ? <div style={{ marginTop: 6, ...wrapText }}>"{active.reviewNote}"</div> : null}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
