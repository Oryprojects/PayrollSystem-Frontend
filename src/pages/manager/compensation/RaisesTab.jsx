import { useState } from 'react';
import { toast } from 'sonner';
import api from '../../../services/api';
import { Badge, C } from '../../../components/ui-kit';
import { DataTable } from '../../../components/ui-kit/ResponsiveTable';
import { formatINR } from '../../../utils/formatINR';
import { dayText } from '../../../utils/employmentPeriods';
import { todayText } from '../../admin/payroll/runDisplay';
import EligibilityBadge from './EligibilityBadge';
import InternConversionDialog from './InternConversionDialog';
import PayStructure from './PayStructure';
import RaiseDialog from './RaiseDialog';
import RequestList from './RequestList';
import { card, hint, money, sectionTitle } from './styles';

/** Everyone who reports to the signed-in manager, with what they earn and where any raise stands; and the raises asked for. */
export default function RaisesTab({ team, months, structure, requests, onChanged, admin = false }) {
  const [raiseFor, setRaiseFor] = useState(null);
  const [convertFor, setConvertFor] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const cancel = async (r) => {
    setBusyId(r.id);
    try {
      await api.post(`/manager/compensation/requests/${r.id}/cancel`);
      toast.success('Request cancelled.');
      onChanged();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not cancel the request.');
    } finally {
      setBusyId(null);
    }
  };

  /** Why no raise can be proposed for them, or '' when one can. The server applies the same rules. */
  const raiseBlock = (e) => (e.eligibility && !e.eligibility.raise ? e.eligibility.reason
    : Number(e.annualCtc) > 0 ? '' : 'No CTC on record. Ask the Admin to set it first.');

  const columns = [
    { key: 'name', label: 'Employee', render: (e) => (
      <div>
        <div style={{ fontWeight: 600 }}>
          {e.name}{e.intern ? <> <Badge tone="info">Intern</Badge></> : null}
          {e.role === 'HR' || e.role === 'MANAGER' ? <> <Badge tone="info">{e.role === 'HR' ? 'HR' : 'Manager'}</Badge></> : null}
        </div>
        <div style={{ fontSize: '0.75rem', color: C.muted }}>{e.employeeId}{e.designation ? ` · ${e.designation}` : ''}</div>
        {e.onProbation && (
          <div data-testid="on-probation" style={{ fontSize: '0.75rem', color: C.muted }}>
            On probation{e.probationEndDate ? ` until ${dayText(e.probationEndDate)}` : ''}
            {e.eligibility?.raise
              ? ': a raise is allowed'
              : e.probationEndDate ? ': a raise can be proposed once they are confirmed' : ': no raise until HR confirms them'}
          </div>
        )}
        {!e.onProbation && e.raiseFromPayMonth && (
          <div data-testid="raise-from" style={{ fontSize: '0.75rem', color: C.muted }}>
            Confirmed: a raise or performance pay can start from {e.raiseFromPayMonth} pay
          </div>
        )}
        {e.intern && e.internshipEndDate && (
          String(e.internshipEndDate).slice(0, 10) < todayText()
            ? <div data-testid="internship-ended" style={{ fontSize: '0.75rem', fontWeight: 700, color: C.amber || '#b45309' }}>
                Internship ended {dayText(e.internshipEndDate)}: decide on Full-Time
              </div>
            : <div data-testid="internship-ends" style={{ fontSize: '0.75rem', color: C.muted }}>
                Internship ends {dayText(e.internshipEndDate)}
              </div>
        )}
      </div>
    ) },
    { key: 'department', label: 'Department', render: (e) => e.department || '—' },
    { key: 'annualCtc', label: 'Annual CTC', render: (e) => <span style={money}>{formatINR(e.annualCtc)}</span> },
    { key: 'monthlyGross', label: 'Monthly', render: (e) => <span style={money}>{formatINR(e.monthlyGross)}</span> },
    { key: 'last', label: 'Last raise', render: (e) => (e.lastIncrement
      ? (e.lastIncrement.conversion
        ? <span>Made Full-Time from {e.lastIncrement.payMonth}</span>
        : <span>+{e.lastIncrement.incrementPct}% from {e.lastIncrement.payMonth}</span>)
      : <span style={{ color: C.muted }}>—</span>) },
    { key: 'eligibility', label: 'Eligibility', render: (e) => <EligibilityBadge eligibility={e.eligibility} /> },
    { key: 'action', label: '', render: (e) => (e.pendingIncrement
      ? <Badge tone="warning">Waiting for HR</Badge>
      : (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setRaiseFor(e)} disabled={!!raiseBlock(e)}
            title={raiseBlock(e) || undefined}
            aria-label={`Propose a raise for ${e.name}`}
            style={{ padding: '6px 14px', borderRadius: 8, border: `1px solid ${raiseBlock(e) ? C.border : C.blue}`, background: raiseBlock(e) ? C.white : C.blueL,
                     color: raiseBlock(e) ? C.muted : C.blue, fontWeight: 700, fontSize: '0.8rem', cursor: raiseBlock(e) ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap' }}>
            Propose raise
          </button>
          {e.intern && (
            <button type="button" onClick={() => setConvertFor(e)} disabled={!(Number(e.annualCtc) > 0)}
              aria-label={`Move ${e.name} to Full-Time`}
              style={{ padding: '6px 14px', borderRadius: 8, border: `1px solid ${C.green}`, background: C.white, color: C.green,
                       fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Make Full-Time
            </button>
          )}
        </div>
      )) },
  ];

  const raises = requests.filter((r) => r.kind === 'INCREMENT');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section aria-labelledby="team-title" style={card}>
        <h2 id="team-title" style={sectionTitle}>{admin ? 'HR staff, managers and your reports' : 'Your team'}</h2>
        <p style={{ ...hint, marginTop: -6, marginBottom: 12 }}>
          A raise always goes to HR for approval and takes effect from the pay month you choose. You cannot propose one for yourself.
        </p>
        <DataTable columns={columns} rows={team} keyField="employeeId" emptyText={admin ? 'There is nobody for you to propose for yet: no HR staff, managers or reports.' : 'No one reports to you yet.'} />
      </section>

      <PayStructure structure={structure} kinds={['INCREMENT']} />

      <section aria-labelledby="raise-requests-title">
        <h2 id="raise-requests-title" style={sectionTitle}>Raise requests</h2>
        <RequestList requests={raises} onCancel={cancel} busyId={busyId} emptyText="You have not proposed any raises." />
      </section>

      {raiseFor && (
        <RaiseDialog
          employee={raiseFor} months={months} structure={structure} onClose={() => setRaiseFor(null)}
          onDone={() => { setRaiseFor(null); onChanged(); }}
        />
      )}
      {convertFor && (
        <InternConversionDialog
          employee={convertFor} months={months} onClose={() => setConvertFor(null)}
          onDone={() => { setConvertFor(null); onChanged(); }}
        />
      )}
    </div>
  );
}
