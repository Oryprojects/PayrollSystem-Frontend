import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import { Button, C } from '../ui-kit';
import { ISSUED_TYPES, issuedLabel, saveFile } from './documentFiles';

const field = { padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`, fontSize: '0.86rem',
  fontFamily: 'inherit', background: C.white, color: C.text };

/** HR/Admin: the documents given to one person (Form 16, letters). They can download them, also after leaving. */
export default function IssuedDocuments({ employeeId }) {
  const [docs, setDocs] = useState([]);
  const [type, setType] = useState('FORM_16');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const input = useRef(null);

  useEffect(() => {
    if (!employeeId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get(`/hr/issued-documents/${employeeId}`);
        if (!cancelled) setDocs(Array.isArray(res.data?.data) ? res.data.data : []);
      } catch {
        if (!cancelled) setDocs([]);
      }
    })();
    return () => { cancelled = true; };
  }, [employeeId, tick]);

  const run = async (request) => {
    setBusy(true);
    try {
      const res = await request();
      toast.success(res.data?.message || 'Saved.');
      setTick((t) => t + 1);
      return true;
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not change the documents.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    const form = new FormData();
    form.append('file', file);
    form.append('documentType', type);
    const ok = await run(() => api.post(`/hr/issued-documents/${employeeId}`, form,
      { headers: { 'Content-Type': 'multipart/form-data' } }));
    if (ok) { setFile(null); if (input.current) input.current.value = ''; }
  };

  return (
    <section style={{ background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, marginTop: 18 }}>
      <h2 style={{ fontSize: '0.95rem', margin: 0, color: C.text }}>Documents from HR</h2>
      <p style={{ fontSize: '0.8rem', color: C.muted, margin: '4px 0 12px' }}>
        Form 16 and letters, as PDF. This person can download them from their own sign-in, also after they have left.
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <select aria-label="Document type" style={field} value={type} onChange={(e) => setType(e.target.value)}>
          {ISSUED_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <input ref={input} aria-label="PDF file" type="file" accept="application/pdf" style={field}
          onChange={(e) => setFile(e.target.files?.[0] || null)} />
        <Button type="button" disabled={!file || busy} style={{ opacity: !file || busy ? 0.55 : 1 }} onClick={add}>Add document</Button>
      </div>
      {docs.map((d) => (
        <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', borderTop: `1px solid ${C.border}`, marginTop: 10, paddingTop: 10, fontSize: '0.85rem' }}>
          <span style={{ color: C.text }}><strong>{issuedLabel(d.documentType)}</strong> <span style={{ color: C.muted }}>{d.originalFilename}</span></span>
          <span style={{ display: 'flex', gap: 8 }}>
            <Button type="button" variant="ghost" onClick={() => saveFile(`/hr/issued-documents/file/${d.id}`, d.originalFilename)
              .catch(() => toast.error('Could not download the document.'))}>Download</Button>
            <Button type="button" variant="ghost" disabled={busy}
              onClick={() => run(() => api.delete(`/hr/issued-documents/${d.id}`))}>Remove</Button>
          </span>
        </div>
      ))}
    </section>
  );
}
