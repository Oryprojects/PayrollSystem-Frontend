import { Badge } from '../../../components/ui-kit';

const TONE = { ELIGIBLE: 'success', DUE: 'info', EXCEPTION: 'success' };

/** Green when a raise can be proposed, blue when one is due, amber when not; the reason is on hover and for screen readers. */
export default function EligibilityBadge({ eligibility }) {
  if (!eligibility) return '—';
  return (
    <span data-testid="eligibility" title={eligibility.reason || undefined} aria-label={eligibility.reason || eligibility.label}>
      <Badge tone={TONE[eligibility.state] || 'warning'}>{eligibility.label}</Badge>
    </span>
  );
}
