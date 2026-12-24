// Shared wizard chrome — used by every stage so Back/Next and loading states are
// identical everywhere. This is what kills the duplicate / misaligned nav buttons:
// stages no longer render their own "← Back to X" / "Next → X"; the layout renders
// ONE <WizardFooter/> per stage instead.

import { useNavigate, useLocation } from 'react-router-dom';
import {
  STAGES,
  viewedStageFromPath,
  stageIndexByNumber,
  canOpenStage,
  lockReasonFor,
} from './wizardStages';
import { usePayrollRun } from '../../../context/PayrollRunContext';

// ── One consistent footer: Back fixed left, Next fixed right ──────────────────
// • No Back on Stage 1, no Next on Stage 7 (the empty side keeps the other button
//   pinned via space-between).
// • Back/Next are pure navigation — the stage's own action button (Sync, Lock,
//   Compute, Confirm, Initiate Payment, Mark Paid) stays in the stage body and does
//   the real FSM transition.
// • Next obeys exactly the same gate as the stepper bubbles and the layout's route
//   guard (`canOpenStage`). This used to be a separate, weaker per-stage table,
//   which let Next reach a stage the route guard then bounced straight back —
//   one rule, in wizardStages.js, is the whole point (QA RUN-UI-002).
export function WizardFooter() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { status, attendanceSyncedThisVisit } = usePayrollRun();

  const viewed = viewedStageFromPath(pathname);
  const idx = stageIndexByNumber(viewed);
  // A PAID run is closed: stepping back to Payment would only show a step that has nothing left to do.
  const prev = idx > 0 && !(status === 'PAID' && viewed === 7) ? STAGES[idx - 1] : null;
  const next = idx >= 0 && idx < STAGES.length - 1 ? STAGES[idx + 1] : null;

  const nextLocked = next != null && !canOpenStage(next.number, status, attendanceSyncedThisVisit);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        marginTop: 32,
        paddingTop: 20,
        borderTop: '1px solid var(--color-hairline)',
      }}
    >
      <div>
        {prev && (
          <button onClick={() => navigate(prev.path)} style={ghostFooterBtn}>
            ← Back to {prev.label}
          </button>
        )}
      </div>
      <div>
        {next && (
          <button
            onClick={() => !nextLocked && navigate(next.path)}
            disabled={nextLocked}
            title={nextLocked ? lockReasonFor(next.number) : undefined}
            style={nextLocked ? disabledFooterBtn : primaryFooterBtn}
          >
            Next: {next.label} →
          </button>
        )}
      </div>
    </div>
  );
}

const ghostFooterBtn = {
  padding: '10px 20px',
  borderRadius: 8,
  border: '1px solid var(--color-hairline)',
  background: 'var(--color-surface)',
  color: 'var(--color-ink-muted)',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
};

const primaryFooterBtn = {
  padding: '10px 22px',
  borderRadius: 8,
  border: 'none',
  background: 'var(--color-primary-hover)',
  color: '#fff',
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
  boxShadow: '0 1px 3px rgba(0,0,0,0.18)',
};

const disabledFooterBtn = {
  ...primaryFooterBtn,
  background: 'var(--color-hairline)',
  color: 'var(--color-ink-muted)',
  cursor: 'not-allowed',
  boxShadow: 'none',
};

// ── Skeletons — replace blank/collapsed loading screens ───────────────────────
// One keyframe, reused. Reserves real height so the layout never collapses to just
// a footer while a stage fetches.
const SHIMMER = '@keyframes ofps-skeleton {0%,100%{opacity:.45}50%{opacity:.85}}';

export function SkeletonLine({ w = '100%', h = 14, style }) {
  return (
    <div
      style={{
        width: w,
        height: h,
        borderRadius: 6,
        background: 'var(--color-hairline)',
        animation: 'ofps-skeleton 1.3s ease-in-out infinite',
        ...style,
      }}
    />
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div
      style={{
        background: 'var(--color-surface)',
        borderRadius: 12,
        border: '1px solid var(--color-hairline)',
        padding: 24,
        marginBottom: 24,
      }}
    >
      <SkeletonLine w="160px" h={16} style={{ marginBottom: 16 }} />
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonLine
          key={i}
          w={`${90 - i * 12}%`}
          style={{ marginBottom: i === lines - 1 ? 0 : 10 }}
        />
      ))}
    </div>
  );
}

// Full-stage skeleton: header + two cards. Use as the loading state inside any stage.
export function WizardSkeleton() {
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', minHeight: '50vh' }}>
      <style>{SHIMMER}</style>
      <SkeletonLine w="240px" h={24} style={{ marginBottom: 10 }} />
      <SkeletonLine w="360px" h={14} style={{ marginBottom: 28 }} />
      <SkeletonCard lines={3} />
      <SkeletonCard lines={2} />
    </div>
  );
}
