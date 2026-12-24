import { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import { PageHeader, C } from '../../components/ui-kit';
import PaymentsTab from './compensation/PaymentsTab';
import RaisesTab from './compensation/RaisesTab';
import { card } from './compensation/styles';

const TABS = [
  { id: 'raises', label: 'Raises' },
  { id: 'payments', label: 'Bonus & allowances' },
];

const list = (res) => (Array.isArray(res?.data?.data) ? res.data.data : []);

/**
 * Manager portal → Compensation. A manager PROPOSES here: a raise for someone on their team, or a one-off bonus, performance
 * allowance or arrears payment for a pay month. HR alone decides EVERY request, whatever its size; everything the rules need (who can
 * be chosen, which months are open, what each pay type allows) comes from the server, which also checks it all again.
 *
 * Who proposes for whom (AuthorizationService.canProposePayFor): a manager for the people who report to them, except HR staff and
 * managers; the Admin for every HR person and every manager, and for the Admin's own reports; nobody for themselves. The Admin
 * portal shows this same screen with `scope="admin"` and its own wording; the server sends each the right list.
 */
export default function Compensation({ scope = 'team' }) {
  const admin = scope === 'admin';
  const [tab, setTab] = useState('raises');
  const [team, setTeam] = useState([]);
  const [months, setMonths] = useState([]);
  const [structure, setStructure] = useState(null);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Every state change below comes after an await, so it never runs synchronously inside the effect that starts a load.
  const load = useCallback(async () => {
    try {
      const [t, m, st, r] = await Promise.all([
        api.get('/manager/compensation/team'),
        api.get('/manager/compensation/pay-months'),
        api.get('/manager/compensation/structure'),
        api.get('/manager/compensation/requests'),
      ]);
      setTeam(list(t));
      setMonths(list(m));
      setStructure(st?.data?.data || null);
      setRequests(list(r));
      setLoadError('');
    } catch (e) {
      setLoadError(e.response?.data?.message || 'Could not load Compensation. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const retry = () => { setLoading(true); load(); };

  return (
    <div style={{ padding: '28px 28px 48px', minHeight: '100vh', background: C.bg }}>
      <PageHeader
        title="Compensation"
        subtitle={admin
          ? 'Propose raises, bonuses, performance allowances and arrears for HR staff, managers and the people who report to you. HR decides every request, whatever its size.'
          : 'Propose raises, bonuses, performance allowances and arrears for your team. HR approves every request, whatever its size. For HR staff and managers, the Admin proposes.'}
      />

      <div role="tablist" aria-label="Compensation" style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
        {TABS.map((t) => (
          <button
            key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            style={{
              padding: '8px 18px', borderRadius: 20, border: '1px solid', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer',
              borderColor: tab === t.id ? C.text : C.border, background: tab === t.id ? C.text : C.white,
              color: tab === t.id ? C.white : C.muted,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ color: C.muted }}>Loading…</div>
      ) : loadError ? (
        <div role="alert" style={{ ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ color: C.red, fontWeight: 600 }}>{loadError}</span>
          <button type="button" onClick={retry}
            style={{ padding: '7px 16px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.white, fontWeight: 700, cursor: 'pointer' }}>
            Try again
          </button>
        </div>
      ) : (
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'raises'
            ? <RaisesTab team={team} months={months} structure={structure} requests={requests} onChanged={load} admin={admin} />
            : <PaymentsTab team={team} months={months} structure={structure} requests={requests} onChanged={load} />}
        </div>
      )}
    </div>
  );
}
