import { render, screen } from '@testing-library/react';
import PayslipTemplate from '../PayslipTemplate';

// QA regression SET-001: the payslip letterhead must render the company name
// saved in Settings → General as TEXT — it used to exist only as the logo
// image's alt attribute, so renaming the company never showed on the payslip.
describe('PayslipTemplate letterhead', () => {
  const data = {
    earningRows: [{ label: 'Basic Salary', amount: 34400 }],
    deductionRows: [{ label: 'Provident Fund (PF)', amount: 1800 }],
    grossSalary: 86000,
    totalDeductions: 1800,
    netPay: 84200,
    month: 'June 2026',
    employeeInfo: { name: 'Arjun Sharma', id: 'EMP-DEMO' },
  };

  it('renders the configured company name as visible text', () => {
    render(
      <PayslipTemplate
        data={data}
        company={{ name: 'Ory Folks Tech Pvt. Ltd.', address: 'Nellore', country: 'India' }}
      />
    );
    expect(screen.getByText('Ory Folks Tech Pvt. Ltd.')).toBeInTheDocument();
  });

  it('omits the name line when no company name is configured', () => {
    const { container } = render(<PayslipTemplate data={data} company={{ address: 'Nellore' }} />);
    expect(container.textContent).not.toContain('Ory Folks Tech Pvt. Ltd.');
  });

  it('renders the full registered address: street line, then City, State - Pincode, Country', () => {
    const { container } = render(
      <PayslipTemplate
        data={data}
        company={{
          name: 'OryFolks Pvt. Ltd.',
          address: 'D.No 25/11/123, Savithri Nagar 3rd Street',
          addressLine2: 'Vedayapalem',
          city: 'Nellore',
          state: 'Andhra Pradesh',
          pincode: '524004',
          country: 'India',
        }}
      />
    );
    const text = container.textContent;
    // Street line keeps Address Line 2 (used to be dropped)
    expect(text).toContain('D.No 25/11/123, Savithri Nagar 3rd Street, Vedayapalem');
    // Locality line carries City, State - Pincode, Country (pincode used to be dropped)
    expect(text).toContain('Nellore, Andhra Pradesh - 524004, India');
  });

  it('degrades cleanly when only some address parts are set', () => {
    const { container } = render(
      <PayslipTemplate
        data={data}
        company={{ name: 'X', address: 'Street 1', pincode: '524004', country: 'India' }}
      />
    );
    expect(container.textContent).toContain('524004, India'); // no dangling "State - "
    expect(container.textContent).not.toContain('- 524004, India');
  });

  it('supports addressLine1 property as fallback to address', () => {
    const { container } = render(
      <PayslipTemplate
        data={data}
        company={{
          name: 'OryFolks Pvt. Ltd.',
          addressLine1: 'D.No 25/11/123, Savithri Nagar 3rd Street',
          addressLine2: 'Vedayapalem',
          city: 'Nellore',
          state: 'Andhra Pradesh',
          pincode: '524004',
          country: 'India',
        }}
      />
    );
    expect(container.textContent).toContain('D.No 25/11/123, Savithri Nagar 3rd Street, Vedayapalem');
    expect(container.textContent).toContain('Nellore, Andhra Pradesh - 524004, India');
  });
});

