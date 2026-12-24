import React, { useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { PayrollRunProvider, usePayrollRun } from '../../../context/PayrollRunContext';
import {
  BASE,
  STAGES,
  runStageFor,
  viewedStageFromPath,
  maxOpenableStageFor,
  canOpenStage,
  lockReasonFor,
} from './wizardStages';
import { WizardFooter, WizardSkeleton } from './wizardChrome';
import { useBreakpoint } from '../../../hooks/useBreakpoint';
import { runStatusLabel } from './runDisplay';

// Re-export so existing imports (e.g. `import { STAGES } from './PayrollWizardLayout'`)
// keep working after the constants moved into wizardStages.js.
export { STAGES, BASE } from './wizardStages';

const STATUS_BADGE_COLORS = {
  DRAFT:             { bg: '#f1f5f9', color: 'var(--color-ink-muted)' },
  ATTENDANCE_LOCKED: { bg: '#fef9c3', color: 'var(--color-warning-text)' },
  PROCESSING:        { bg: '#e0e7ff', color: 'var(--color-primary-hover)' },
  COMPUTED:          { bg: 'var(--color-primary-light)', color: 'var(--color-primary-hover)' },
  MANAGER_REVIEW:    { bg: 'var(--color-warning-light)', color: 'var(--color-warning-text)' },
  APPROVED:          { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  PAYMENT_INITIATED: { bg: '#cffafe', color: '#0e7490' },
  PAID:              { bg: 'var(--color-success-light)', color: 'var(--color-success-text)' },
};

function WizardContent() {
  const { status, runId, currentRun, isLoading, refreshRun, attendanceSyncedThisVisit } = usePayrollRun();
  const navigate = useNavigate();
  const location = useLocation();

  // The THREE independent signals:
  //   viewedStage   = which page you're on            → drives the active highlight
  //   runStage      = how far the run has ACTUALLY progressed (backend FSM) → drives the ✓ checkmarks
  //   visitedStages = which pages you've navigated through this session → drives the
  //                   lighter "been here" tint on the path. QA: the stepper looked
  //                   "stuck" gray on stages the admin had already walked through,
  //                   because completion was gated entirely on the backend transition
  //                   (Submit to HR, etc.) rather than on-page navigation. Keeping
  //                   ✓/green exclusively backend-confirmed (see below) while still
  //                   giving visited stages SOME color resolves both complaints.
  const viewedStage = viewedStageFromPath(location.pathname);
  const runStage = runStageFor(status);
  const { isLaptopUp } = useBreakpoint();
  const currentStage = STAGES.find(s => s.number === viewedStage);

  // "Adjust state while rendering" (React's own pattern for this exact case):
  // compare the route-derived viewedStage against the last-seen value and, only
  // when it changed, fold it into the accumulated set — inline in the render
  // body, not inside an effect, so there's no extra setState-in-effect render
  // pass and no ref access during render.
  const [visitedStages, setVisitedStages] = useState(() => new Set([viewedStage]));
  const [lastViewedStage, setLastViewedStage] = useState(viewedStage);
  if (viewedStage !== lastViewedStage) {
    setLastViewedStage(viewedStage);
    setVisitedStages(prev => new Set(prev).add(viewedStage));
  }

  // Hydrate once on mount.
  useEffect(() => {
    if (runId) refreshRun(runId);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Guard: no active run and not on Stage 1 → send to Initiate.
  useEffect(() => {
    const onInitiate =
      location.pathname === BASE || location.pathname === `${BASE}/initiate`;
    if (!runId && !onInitiate) {
      navigate(`${BASE}/initiate`, { replace: true });
    }
  }, [runId, location.pathname, navigate]);

  // Resume: landing on the wizard's entry route (sidebar "Run Payroll" link, or
  // /initiate directly) with a run that has already progressed past Stage 1
  // used to always render Stage 1 regardless — there was nothing that carried
  // you forward to wherever you actually left off (QA: "resume" only worked if
  // you happened to still be on the right URL). Once, per visit, jump straight
  // to the stage the run has reached. Fires only ONCE per mount (hasAutoResumedRef)
  // so it never fights deliberately navigating back to an earlier stage
  // afterward (e.g. clicking the Stage 1 bubble to review it read-only).
  const hasAutoResumedRef = useRef(false);
  useEffect(() => {
    if (hasAutoResumedRef.current) return;
    if (!runId || !currentRun || !status) return; // wait for hydration
    hasAutoResumedRef.current = true;
    const onEntryRoute =
      location.pathname === BASE || location.pathname === `${BASE}/` || location.pathname === `${BASE}/initiate`;
    if (!onEntryRoute) return;
    const resumeStage = runStageFor(status);
    if (resumeStage > 1) {
      const target = STAGES.find((s) => s.number === resumeStage);
      if (target) navigate(target.path, { replace: true });
    }
  }, [runId, currentRun, status, location.pathname, navigate]);

  // Guard: a stage the run hasn't reached yet → bounce back to the furthest one
  // it HAS reached. This closes the direct-URL hole that the stepper gate alone
  // can't (typing /admin/payroll/run/paid on a DRAFT run used to render Stage 7
  // with dead buttons). Waits for the run to hydrate so we never redirect off a
  // legitimately-reached stage just because `status` is briefly undefined.
  useEffect(() => {
    if (!runId || !currentRun || !status) return;
    if (!canOpenStage(viewedStage, status, attendanceSyncedThisVisit)) {
      // Land back on the furthest stage that's actually open — usually Stage 1
      // (e.g. a DRAFT run whose Stage 2 hasn't been verified this visit yet).
      const ceiling = maxOpenableStageFor(status);
      const openCeiling = canOpenStage(ceiling, status, attendanceSyncedThisVisit) ? ceiling : ceiling - 1;
      const target = STAGES.find((s) => s.number === openCeiling);
      if (target) {
        toast.error(lockReasonFor(viewedStage));
        navigate(target.path, { replace: true });
      }
    }
  }, [runId, currentRun, status, viewedStage, attendanceSyncedThisVisit, navigate]);

  const badge = STATUS_BADGE_COLORS[status] || STATUS_BADGE_COLORS.DRAFT;
  const showHydrateSkeleton = isLoading && !currentRun;

  return (
    <div style={{ minHeight: '100%', background: 'var(--color-surface-page)' }}>
      {/* ── Sticky stage progress bar ──────────────────────────────────────
          This route is registered as full-bleed in DashboardLayout (shell gives
          it zero padding), so this header owns its own top padding directly and
          sits flush at top:0 — no negative-margin breakout needed. That trick
          left the shell's 2rem top padding un-cancellable under a sticky element
          (QA: visible gap above the breadcrumb on Run Payroll). See Settings.jsx
          for the same fullBleed + self-padded-sticky-header pattern. */}
      <div
        style={{
          background: 'var(--color-surface)',
          borderBottom: '1px solid var(--color-hairline)',
          padding: '20px 24px 0',
          position: 'sticky',
          top: 0,
          zIndex: 20,
        }}
      >
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <p
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--color-ink-muted)',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              marginBottom: 12,
            }}
          >
            Payroll process
          </p>

          {isLaptopUp ? (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 0 }}>
            {STAGES.map((stage, idx) => {
              // Completed = the run has moved past this stage (or the run is PAID).
              // This stays STRICTLY backend-confirmed — never inferred from
              // navigation — so it can never falsely claim an action (Submit to
              // HR, Manager Approval, ...) happened when it hasn't.
              const isCompleted = stage.number < runStage || status === 'PAID';
              // Active = the page you're currently viewing. Route-driven, so it
              // follows navigation even while the run sits in an earlier state.
              const isActive = stage.number === viewedStage;
              // Visited = you've navigated through this stage's page this session,
              // but the backend hasn't confirmed it (e.g. you moved on to Stage 2
              // before clicking Submit to HR on Stage 1). Gets a lighter tint so
              // the path you've actually walked isn't visually identical to a
              // stage you've never opened.
              const isVisited = !isCompleted && !isActive && visitedStages.has(stage.number);
              // Locked = further ahead than the run has actually got, OR (Stage 2
              // specifically, while still DRAFT) not yet verified by a sync/upload
              // this visit. Clicking one must NOT navigate (QA RUN-UI-002) — it
              // explains what to do instead.
              const isLocked = !canOpenStage(stage.number, status, attendanceSyncedThisVisit);
              const isLast = idx === STAGES.length - 1;

              const bubbleBg = isActive
                ? 'var(--color-primary-hover)'
                : isCompleted
                ? 'var(--color-success)'
                : isVisited
                ? 'var(--color-primary-light)'
                : 'var(--color-hairline)';
              const bubbleColor = isActive || isCompleted
                ? '#fff'
                : isVisited
                ? 'var(--color-primary-hover)'
                : 'var(--color-ink-muted)';
              const labelColor = isActive
                ? 'var(--color-primary-hover)'
                : isCompleted
                ? 'var(--color-success)'
                : isVisited
                ? 'var(--color-primary-hover)'
                : 'var(--color-ink-muted)';

              return (
                <div key={stage.number} style={{ display: 'flex', alignItems: 'flex-start', flex: 1 }}>
                  <div
                    onClick={() =>
                      isLocked ? toast.error(lockReasonFor(stage.number)) : navigate(stage.path)
                    }
                    role="button"
                    tabIndex={0}
                    aria-disabled={isLocked}
                    title={isLocked ? lockReasonFor(stage.number) : undefined}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      isLocked ? toast.error(lockReasonFor(stage.number)) : navigate(stage.path);
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      flex: 1,
                      cursor: isLocked ? 'not-allowed' : 'pointer',
                      opacity: isLocked ? 0.55 : 1,
                    }}
                  >
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 13,
                        fontWeight: 700,
                        background: bubbleBg,
                        color: bubbleColor,
                        border: isActive ? '2px solid var(--color-primary-hover)' : '2px solid transparent',
                        transition: 'background 0.2s',
                      }}
                    >
                      {/* Active page shows its number even when the run has passed it,
                          so "you are here" is never ambiguous. Otherwise a passed
                          stage shows a check. */}
                      {isCompleted && !isActive ? '✓' : stage.number}
                    </div>
                    <span
                      style={{
                        marginTop: 6,
                        fontSize: 11,
                        textAlign: 'center',
                        fontWeight: isActive ? 700 : 500,
                        color: labelColor,
                        lineHeight: 1.3,
                        maxWidth: 84,
                      }}
                    >
                      {stage.label}
                    </span>
                  </div>

                  {!isLast && (
                    <div
                      style={{
                        height: 2,
                        flex: 1,
                        marginTop: 15,
                        background: stage.number < runStage
                          ? 'var(--color-success)'
                          : visitedStages.has(stage.number) && visitedStages.has(stage.number + 1)
                          ? 'var(--color-primary-light)'
                          : 'var(--color-hairline)',
                        transition: 'background 0.2s',
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          ) : (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-ink)' }}>
                  {currentStage?.label}
                </span>
                <span style={{ fontSize: 12, color: 'var(--color-ink-muted)' }}>
                  Step {viewedStage} of {STAGES.length}
                </span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: 'var(--color-hairline)', overflow: 'hidden' }}>
                <div style={{ height: '100%', borderRadius: 99, background: 'var(--color-primary-hover)', width: `${(viewedStage / STAGES.length) * 100}%`, transition: 'width 0.3s' }} />
              </div>
            </div>
          )}

          <div style={{ textAlign: 'right', padding: '8px 0 4px', minHeight: 28 }}>
            {status && (
              <span
                style={{
                  display: 'inline-block',
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '2px 10px',
                  borderRadius: 999,
                  background: badge.bg,
                  color: badge.color,
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                }}
              >
                {runStatusLabel(status)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Stage content ─────────────────────────────────────────────────
          minHeight reserves space so a loading/empty stage never collapses the
          footer up the page. One shared <WizardFooter/> — the old standalone
          BackButton is gone, and stages no longer render their own nav buttons. */}
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: '32px 24px', minHeight: '60vh' }}>
        {showHydrateSkeleton ? <WizardSkeleton /> : <Outlet />}
        <WizardFooter />
      </div>
    </div>
  );
}

export default function PayrollWizardLayout() {
  return (
    <PayrollRunProvider>
      <WizardContent />
    </PayrollRunProvider>
  );
}
