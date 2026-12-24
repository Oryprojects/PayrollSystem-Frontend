import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import EmployeeDrawer from './EmployeeDrawer';

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'admin' } }) }));
vi.mock('../../../hooks/useBreakpoint', () => ({ useBreakpoint: () => ({ isMobile: false }) }));
vi.mock('../../../components/ui/SlideOutDrawer', () => ({ default: ({ children }) => <div>{children}</div> }));

const meena = { id: 4, employeeId: 'EMP004', name: 'Meena Iyer', status: 'Active', salary: 38000, annualCtc: null };

// Bug-013: for a record with no CTC the panel and the manager's screen must give one figure, 12 x gross.
describe('employee panel annual CTC', () => {
  it('shows 12 x the Monthly Gross when the record has no CTC', () => {
    render(<EmployeeDrawer isOpen onClose={() => {}} onEdit={() => {}} employee={meena} />);
    expect(screen.getByText(/Annual CTC/).textContent).toContain('4,56,000');
  });

  it('shows the CTC on record when there is one', () => {
    render(<EmployeeDrawer isOpen onClose={() => {}} onEdit={() => {}} employee={{ ...meena, annualCtc: 500000 }} />);
    expect(screen.getByText(/Annual CTC/).textContent).toContain('5,00,000');
  });
});
