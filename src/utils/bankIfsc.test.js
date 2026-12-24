import { describe, it, expect } from 'vitest';
import { bankIfscCode, ifscBankProblem, ifscExample } from './bankIfsc';
import { validateIfsc } from './employeeValidation';

// Bug-012: the IFSC shown and accepted follows the bank.
describe('bank and IFSC', () => {
  it('reads the bank name however it is typed', () => {
    expect(bankIfscCode('Axis Bank')).toBe('UTIB');
    expect(bankIfscCode('  AXIS BANK LTD. ')).toBe('UTIB');
    expect(bankIfscCode('Punjab & Sind Bank')).toBe('PSIB');
    expect(bankIfscCode('Bank of India')).toBe('BKID');
    expect(bankIfscCode('constructor')).toBeNull();
  });

  it('shows the bank\'s own code in the example, and a general one for a bank that is not listed', () => {
    expect(ifscExample('Axis Bank')).toBe('UTIB0001234');
    expect(ifscExample('Nellore Co-operative Bank')).toBe('HDFC0001234');
    expect(ifscExample('')).toBe('HDFC0001234');
  });

  it('refuses another bank\'s IFSC, and nothing else', () => {
    expect(ifscBankProblem('Axis Bank', 'HDFC0001234')).toContain('whose codes start with UTIB');
    expect(ifscBankProblem('Axis Bank', 'utib0000007')).toBe('');
    expect(ifscBankProblem('Nellore Co-operative Bank', 'HDFC0001234')).toBe('');
    expect(validateIfsc('HDFC0001234', { bankName: 'ICICI Bank' })).toContain('ICIC0001234');
    expect(validateIfsc('HDFC0001234', { bankName: 'HDFC Bank' })).toBe('');
    expect(validateIfsc('HDFC0001234')).toBe('');
  });
});
