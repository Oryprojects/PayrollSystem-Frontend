import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import api from '../../services/api';
import { Button, C, PageHeader } from '../../components/ui-kit';
import { useAuth } from '../../context/AuthContext';
import { issuedLabel, saveFile } from '../../components/documents/documentFiles';
import { formatINR } from '../../utils/formatINR';

const card = { background: C.white, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, marginBottom: 18 };
const line = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
  borderTop: `1px solid ${C.border}`, padding: '10px 0', fontSize: '0.88rem', color: C.text };
const muted = { color: C.muted, fontSize: '0.82rem' };

const monthName = (m) => String(m || '').charAt(0).toUpperCase() + String(m || '').slice(1).toLowerCase();

/** The read-only view of someone who has left: their payslips and the documents HR gave them. */
export default function LeaverHome() {
  const { user } = useAuth();
  const [payslips, setPayslips] = useState(null);
  const [docs, setDocs] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [pay, mine] = await Promise.all([api.get('/employee/payslips'), api.get('/employee/documents')]);
        if (cancelled) return;
        setPayslips(Array.isArray(pay.data) ? pay.data : []);
        setDocs((Array.isArray(mine.data?.data) ? mine.data.data : []).filter((d) => d.status === 'ISSUED'));
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const save = (url, name) => saveFile(url, name).catch(() => toast.error('Could not download the file. Please try again.'));

  return (
    <div style={{ padding: 28 }}>
      <PageHeader title={`Your documents${user?.name ? `, ${user.name}` : ''}`}
        subtitle="You have left the company. This sign-in is read-only: download your payslips and the documents HR gave you." />
      {failed && <div role="alert" style={card}>Could not load your documents. Please try again.</div>}

      <section style={card}>
        <h2 style={{ fontSize: '1rem', margin: '0 0 6px', color: C.text }}>Documents from HR</h2>
        {docs === null && !failed && <div style={muted}>Loading...</div>}
        {docs?.length === 0 && <div style={muted}>Nothing yet. Ask HR for Form 16 or a letter and it will appear here.</div>}
        {docs?.map((d) => (
          <div key={d.id} style={line}>
            <span><strong>{issuedLabel(d.documentType)}</strong> <span style={muted}>{d.originalFilename}</span></span>
            <Button type="button" variant="ghost" onClick={() => save(`/employee/documents/${d.id}/download`, d.originalFilename)}>Download</Button>
          </div>
        ))}
      </section>

      <section style={card}>
        <h2 style={{ fontSize: '1rem', margin: '0 0 6px', color: C.text }}>Payslips</h2>
        {payslips === null && !failed && <div style={muted}>Loading...</div>}
        {payslips?.length === 0 && <div style={muted}>No payslips.</div>}
        {payslips?.map((p) => (
          <div key={p.id} style={line}>
            <span><strong>{monthName(p.month)} {p.year}</strong>{p.netSalary != null && <span style={muted}> · net {formatINR(Number(p.netSalary))}</span>}</span>
            <Button type="button" variant="ghost"
              onClick={() => save(`/employee/payslip/${p.employeeId}/${p.month}/${p.year}/pdf`, `Payslip-${monthName(p.month)}-${p.year}.pdf`)}>
              Download PDF
            </Button>
          </div>
        ))}
      </section>
    </div>
  );
}
