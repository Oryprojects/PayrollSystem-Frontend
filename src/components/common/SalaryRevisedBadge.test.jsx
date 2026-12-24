import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SalaryRevisedBadge from './SalaryRevisedBadge';
import { salaryRevisedText } from '../../utils/salaryRevised';

const raise = { payMonth: 'SEP 2026', oldGross: '60000.00', newGross: '75000.00', conversion: false };
const conversion = {
  payMonth: 'SEP 2026', oldGross: '15000.00', newGross: '40000.00', conversion: true, oldDesignation: 'Intern', newDesignation: 'Software Engineer',
};

describe('salaryRevisedText', () => {
  it('says what changed and from which pay month, for a raise', () => {
    expect(salaryRevisedText(raise)).toBe('Salary revised: ₹60,000 → ₹75,000 a month, from SEP 2026 pay');
  });

  it('names the old and new role for an intern moved to Full-Time', () => {
    expect(salaryRevisedText(conversion))
      .toBe('Moved to Full-Time: Intern → Software Engineer, ₹15,000 → ₹40,000 a month, from SEP 2026 pay');
  });

  it('leaves the amounts out for a raise approved before they were kept', () => {
    expect(salaryRevisedText({ payMonth: 'JUL 2026', firstPaidIn: 'SEP 2026', oldGross: 75000, newGross: 83333, conversion: false }))
      .toBe('Salary revised: ₹75,000 → ₹83,333 a month, from JUL 2026 pay (the months before SEP 2026 get the difference as arrears)');
    expect(salaryRevisedText({ payMonth: 'SEP 2026', firstPaidIn: 'SEP 2026', oldGross: 60000, newGross: 75000, conversion: false }))
      .toBe('Salary revised: ₹60,000 → ₹75,000 a month, from SEP 2026 pay');
    expect(salaryRevisedText({ payMonth: 'SEP 2026', oldGross: null, newGross: null, conversion: false }))
      .toBe('Salary revised: from SEP 2026 pay');
  });

  it('is empty when nothing was revised', () => {
    expect(salaryRevisedText(null)).toBe('');
  });
});

describe('SalaryRevisedBadge', () => {
  it('shows a badge with the full sentence as its tooltip', () => {
    render(<SalaryRevisedBadge revised={raise} />);
    const badge = screen.getByTestId('salary-revised');
    expect(badge).toHaveTextContent('Salary revised');
    expect(badge).toHaveAttribute('title', 'Salary revised: ₹60,000 → ₹75,000 a month, from SEP 2026 pay');
  });

  it('says Now Full-Time for a conversion', () => {
    render(<SalaryRevisedBadge revised={conversion} />);
    expect(screen.getByTestId('salary-revised')).toHaveTextContent('Now Full-Time');
  });

  it('renders nothing for any other month', () => {
    const { container } = render(<SalaryRevisedBadge revised={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
