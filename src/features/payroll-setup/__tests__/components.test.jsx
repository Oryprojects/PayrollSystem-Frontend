import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ConfidenceBadge from '../components/ConfidenceBadge';
import ComputationBreakdown from '../components/smart/ComputationBreakdown';
import AssistPanel from '../components/smart/AssistPanel';
import { computeEmployee, buildMathConfig } from '../utils/payrollMath';
import { defaultConfig } from '../schemas/schemas';

describe('ConfidenceBadge', () => {
  it('labels by threshold', () => {
    const { rerender } = render(<ConfidenceBadge confidence={0.95} />);
    expect(screen.getByText('High')).toBeInTheDocument();
    rerender(<ConfidenceBadge confidence={0.7} />);
    expect(screen.getByText('Medium')).toBeInTheDocument();
    rerender(<ConfidenceBadge confidence={0.3} />);
    expect(screen.getByText('Low')).toBeInTheDocument();
  });
});

describe('ComputationBreakdown', () => {
  it('renders every Appendix-A line including Net pay', () => {
    const r = computeEmployee({ employeeId: 'E1', gross: 50000, lopDays: 1 }, buildMathConfig(defaultConfig));
    render(<ComputationBreakdown steps={r.steps} />);
    expect(screen.getByText('CTC gross (monthly)')).toBeInTheDocument();
    expect(screen.getByText('LOP deduction')).toBeInTheDocument();
    expect(screen.getByText('Net pay')).toBeInTheDocument();
  });
});

describe('AssistPanel', () => {
  it('is hidden when AI-assist is disabled (default)', () => {
    const { container } = render(<AssistPanel context={{}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
