import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatCard, Button, Badge, PageHeader } from '../index';

describe('ui-kit primitives', () => {
  it('StatCard renders value + label', () => {
    render(<StatCard label="Net Pay" value="₹4,20,000" />);
    expect(screen.getByText('₹4,20,000')).toBeInTheDocument();
    expect(screen.getByText('Net Pay')).toBeInTheDocument();
  });

  it('Button renders its label and click fires', () => {
    let clicked = false;
    render(<Button variant="cta" onClick={() => { clicked = true; }}>Run Payroll</Button>);
    screen.getByText('Run Payroll').click();
    expect(clicked).toBe(true);
  });

  it('Badge renders children', () => {
    render(<Badge tone="success">Approved</Badge>);
    expect(screen.getByText('Approved')).toBeInTheDocument();
  });

  it('PageHeader renders title + subtitle', () => {
    render(<PageHeader title="Dashboard" subtitle="Welcome back" />);
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
  });
});
