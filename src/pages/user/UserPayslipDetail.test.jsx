import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import UserPayslipDetail from './UserPayslipDetail';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

const renderAt = (path) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route path="/employee/payslips/:year/:month" element={<UserPayslipDetail />} /></Routes>
  </MemoryRouter>
);

// BUG-001 (UI-EMP-DASH-003)
describe('UserPayslipDetail', () => {
  it('shows every payslip field for the requested period with masked PAN/UAN', async () => {
    api.get.mockResolvedValue({ data: {
      employeeName: 'Asha', employeeId: 'E1', month: 'July', year: 2026, status: 'Locked',
      basicSalary: 20000, hra: 10000, convenienceAllowance: 1600, medicalAllowance: 1250, specialAllowance: 5000,
      grossSalary: 37850, pf: 1800, professionalTax: 200, esi: 0, tds: 500, lop: 0, totalDeductions: 2500,
      netSalary: 35350.6, lopDays: 0, maskedPan: 'XXXXXX234F', maskedUan: 'XXXXXXXX9012',
    } });
    renderAt('/employee/payslips/2026/7');
    expect(await screen.findByText('Payslip — July 2026')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/employee/payslips/2026/7');
    for (const l of ['Basic', 'HRA', 'Conveyance', 'Medical', 'Special', 'PF', 'PT', 'ESI', 'TDS', 'LOP', 'Net Pay']) {
      expect(screen.getByText(l)).toBeInTheDocument();
    }
    expect(screen.getAllByText('₹0').length).toBeGreaterThan(0);   // zero shows as ₹0, not ₹0.00
    expect(screen.queryByText(/\.00/)).not.toBeInTheDocument();
    expect(screen.getByText('XXXXXX234F')).toBeInTheDocument();
    expect(screen.getByText('XXXXXXXX9012')).toBeInTheDocument();
    expect(screen.getByText('₹35,351')).toBeInTheDocument();       // 35350.6 rounds off
  });

  const baseSlip = {
    employeeName: 'Asha', employeeId: 'E1', month: 'September', year: 2026, status: 'Locked', basicSalary: 30000, hra: 15000,
    grossSalary: 75000, totalDeductions: 2000, netSalary: 73000, lopDays: 0,
  };

  it('tells the employee, in the first month on a revised salary, that their salary was revised', async () => {
    api.get.mockResolvedValue({ data: { ...baseSlip, salaryRevised: {
      payMonth: 'SEP 2026', oldGross: '60000.00', newGross: '75000.00', conversion: false, oldDesignation: null, newDesignation: null,
    } } });
    renderAt('/employee/payslips/2026/9');
    const note = await screen.findByTestId('salary-revised-note');
    expect(note).toHaveTextContent('Your salary was revised.');
    expect(note).toHaveTextContent('This is the first payslip on your new pay.');
    expect(note).toHaveTextContent('₹60,000 → ₹75,000 a month, from SEP 2026 pay');
  });

  it('says an intern is now Full-Time, with the role', async () => {
    api.get.mockResolvedValue({ data: { ...baseSlip, salaryRevised: {
      payMonth: 'SEP 2026', oldGross: '15000.00', newGross: '40000.00', conversion: true, oldDesignation: 'Intern', newDesignation: 'Software Engineer',
    } } });
    renderAt('/employee/payslips/2026/9');
    const note = await screen.findByTestId('salary-revised-note');
    expect(note).toHaveTextContent('You are now a Full-Time employee.');
    expect(note).toHaveTextContent('Intern → Software Engineer');
  });

  it('shows no note in any other month', async () => {
    api.get.mockResolvedValue({ data: { ...baseSlip, month: 'October', salaryRevised: null } });
    renderAt('/employee/payslips/2026/10');
    expect(await screen.findByText('Payslip — October 2026')).toBeInTheDocument();
    expect(screen.queryByTestId('salary-revised-note')).not.toBeInTheDocument();
  });

  it('shows a recovery as an Arrears line below zero, so the lines add up to the gross (2026-12-11)', async () => {
    api.get.mockResolvedValue({ data: { ...baseSlip, month: 'October', salaryRevised: null, arrears: -81333, bonus: 0, grossSalary: 2000 } });
    renderAt('/employee/payslips/2026/10');
    expect(await screen.findByText('Arrears')).toBeInTheDocument();
    expect(screen.getByText(/81,333/)).toBeInTheDocument();
    expect(screen.queryByText('Bonus')).not.toBeInTheDocument();   // a zero line stays hidden
  });

  it('says so when there is no payslip for the period', async () => {
    api.get.mockRejectedValue({ response: { status: 404 } });
    renderAt('/employee/payslips/2026/7');
    expect(await screen.findByRole('alert')).toHaveTextContent('No payslip is available');
  });
});
