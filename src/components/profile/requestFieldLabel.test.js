import { describe, it, expect } from 'vitest';
import { requestFieldLabel } from './requestFieldLabel';

describe('requestFieldLabel', () => {
  it('uses the label the profile screens use for the fields a person can ask to change', () => {
    expect(requestFieldLabel('phone')).toBe('Phone');
    expect(requestFieldLabel('bankAccountNumber')).toBe('Bank account number');
    expect(requestFieldLabel('ifscCode')).toBe('IFSC code');
    expect(requestFieldLabel('emergencyContactPhone')).toBe('Emergency contact phone');
    expect(requestFieldLabel('dateOfBirth')).toBe('Date of birth');
  });

  it('spells out a field it has no label for, instead of printing its stored name', () => {
    expect(requestFieldLabel('workLocation')).toBe('Work location');
    expect(requestFieldLabel('probation_end_date')).toBe('Probation end date');
  });

  it('says "Field" for nothing', () => {
    expect(requestFieldLabel(null)).toBe('Field');
    expect(requestFieldLabel('')).toBe('Field');
  });
});
