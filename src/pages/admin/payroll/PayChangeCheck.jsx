import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import api from '../../../services/api';
import { C } from '../../../components/ui-kit';
import { formatINR } from '../../../utils/formatINR';

/** Anyone whose net pay moved more than 20% from the month before, to be looked at before the run is approved. */
export default function PayChangeCheck({ runId, refreshKey }) {
  const [report, setReport] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await api.get(`/v1/payroll/runs/${runId}/pay-changes`);
        if (!cancelled) setReport(data?.data || null);
      } catch {
        if (!cancelled) setReport(null);      // an extra check: the run itself is unaffected
      }
    })();
    return () => { cancelled = true; };
  }, [runId, refreshKey]);

  if (!report?.changes?.length) return null;
  return (
    <div role="status" data-testid="pay-changes" style={{ background: C.white, border: `1px solid ${C.amber}`, borderRadius: 12, padding: '14px 16px', marginBottom: 16 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, color: C.text, fontSize: '0.9rem' }}>
        <AlertTriangle size={16} color={C.amberDeep} />
        Check before approving: {report.changes.length} {report.changes.length === 1 ? 'person’s' : 'people’s'} net pay moved more
        than {Number(report.limitPercent)}% from {report.comparedWith}
      </div>
      <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: C.textMid, fontSize: '0.85rem' }}>
        {report.changes.map((c) => (
          <li key={c.employeeId}>
            <strong>{c.name}</strong> ({c.employeeId}): {formatINR(c.before)} → {formatINR(c.now)} ({Number(c.percent) > 0 ? '+' : ''}{Number(c.percent)}%)
            {c.reason ? <span style={{ color: C.muted }}> — {c.reason}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
