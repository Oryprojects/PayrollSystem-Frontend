import { describe, it, expect } from 'vitest';
import { adjustableReportIds } from './payAdjustRules';

// A manager's own employee row reports to their own email, so /manager/team lists them. The server refuses an adjustment on the
// caller's own record; the screen must not offer one.
describe('adjustableReportIds', () => {
  const team = [{ employeeId: 'EMP-1' }, { employeeId: 'EMP-DEMO-MGR' }, { employeeId: 'EMP-2' }];

  it('leaves out the signed-in manager themselves', () => {
    expect([...adjustableReportIds(team, 'EMP-DEMO-MGR')]).toEqual(['EMP-1', 'EMP-2']);
  });

  it('matches the manager\'s own id without regard to case', () => {
    expect(adjustableReportIds(team, 'emp-demo-mgr').has('EMP-DEMO-MGR')).toBe(false);
  });

  it('keeps everyone when the own id is not known', () => {
    expect(adjustableReportIds(team, null).size).toBe(3);
    expect(adjustableReportIds(team, undefined).size).toBe(3);
  });

  it('copes with an empty or malformed team', () => {
    expect(adjustableReportIds(undefined, 'EMP-1').size).toBe(0);
    expect(adjustableReportIds([{}, null, { employeeId: '' }], 'EMP-1').size).toBe(0);
  });
});
