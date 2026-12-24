// Single source of truth for the payroll-run wizard's stage list and the two
// independent "which stage" questions:
//   • viewedStageFromPath(pathname) → the stage the USER is looking at (drives the
//     active highlight + Back/Next). Route-driven.
//   • runStageFor(status)           → the stage the RUN has actually reached (drives
//     the green "completed" checkmarks + connector colour). FSM-driven.
//
// Keeping these in their own file means PayrollWizardLayout and WizardFooter can both
// import them without a circular dependency.

export const BASE = '/admin/payroll/run';

// Stage labels are deliberately PLAIN language (no jargon like "wizard",
// "initiate", "sync") so HR / testers / managers read them without a glossary.
export const STAGES = [
  { number: 1, label: 'Get Attendance',    path: `${BASE}/initiate` },
  { number: 2, label: 'Check & Lock',      path: `${BASE}/review` },
  { number: 3, label: 'Calculate Salaries', path: `${BASE}/process` },
  { number: 4, label: 'Verify Results',    path: `${BASE}/verify` },
  { number: 5, label: 'Manager Approval',  path: `${BASE}/approval` },
  { number: 6, label: 'Payment',           path: `${BASE}/payment` },
  { number: 7, label: 'Finalize',          path: `${BASE}/paid` },
];

// FSM status → the stage the run has reached. Used ONLY for progress (checkmarks /
// connector colour / read-only gating), never for the active highlight.
export const STATUS_TO_STAGE = {
  DRAFT:             1,
  ATTENDANCE_REVIEW: 2,
  ATTENDANCE_LOCKED: 3,
  PROCESSING:        3,
  COMPUTED:          4,
  MANAGER_REVIEW:    5,
  APPROVED:          6,
  PAYMENT_INITIATED: 7,
  PAID:              7,
};

export const runStageFor = (status) => STATUS_TO_STAGE[status] ?? 1;

// ── Forward-navigation gate (QA bug RUN-UI-002) ──────────────────────────────
// The stepper used to navigate anywhere on click, so an admin on a DRAFT run
// could open "Calculate Salaries" — or type /paid — and land on a stage whose
// preconditions were never met. Stages defended themselves only by disabling
// their own buttons, which reads as a broken screen rather than a locked one.
//
// The furthest stage you may OPEN, given how far the run has actually got:
//   • Stages 3–7 each map 1:1 onto the FSM status that unlocks them
//     (ATTENDANCE_LOCKED→3, COMPUTED→4, MANAGER_REVIEW→5, APPROVED→6,
//     PAYMENT_INITIATED→7), so `runStage` is already the right ceiling.
//   • Stage 2 is the exception: Stage 1's action is the attendance sync, which
//     deliberately leaves the run in DRAFT (locking is a separate, explicit
//     step). runStage therefore stays 1 after a perfectly good sync, so Stage 2
//     must always be reachable — otherwise you could never get to the screen
//     that submits and locks.
// Going BACK to any already-reached stage is always allowed.
export const maxOpenableStageFor = (status) => Math.max(runStageFor(status), 2);

// `attendanceSyncedThisVisit` defaults to true so every existing caller that
// doesn't pass it (tests included) keeps the old FSM-only behaviour. The two
// real UI call sites (WizardFooter, PayrollWizardLayout) pass the live flag
// from PayrollRunContext: while the run still sits in DRAFT, Stage 2 (Check &
// Lock) is only actually open once THIS visit has synced attendance — a DRAFT
// run can otherwise carry rows synced days ago in an earlier session, and
// opening Stage 2 on those never verifies they're still right.
export const canOpenStage = (stageNumber, status, attendanceSyncedThisVisit = true) => {
  if (stageNumber > maxOpenableStageFor(status)) return false;
  if (stageNumber === 2 && status === 'DRAFT' && !attendanceSyncedThisVisit) return false;
  return true;
};

// Why a given stage is still locked — phrased as the action that unlocks it, so
// the message tells the user what to DO, not merely that they may not proceed.
export const STAGE_LOCK_REASON = {
  2: 'Sync attendance from HRMS or upload an Excel sheet in Step 1 first.',
  3: 'Lock attendance in Step 2 before calculating salaries.',
  4: 'Run the salary calculation in Step 3 first.',
  5: 'Send the register for manager approval in Step 4 first.',
  6: 'All departments must approve in Step 5 first.',
  7: 'Initiate payment in Step 6 first.',
};

export const lockReasonFor = (stageNumber) =>
  STAGE_LOCK_REASON[stageNumber] ?? 'Complete the earlier steps first.';

// Route → the stage being viewed. The index route (`${BASE}` / `${BASE}/`) renders
// Stage 1 (Initiate & Sync), so it resolves to 1.
export function viewedStageFromPath(pathname) {
  if (pathname === BASE || pathname === `${BASE}/`) return 1;
  const hit = STAGES.find((s) => pathname === s.path);
  return hit ? hit.number : 1;
}

export const stageIndexByNumber = (n) => STAGES.findIndex((s) => s.number === n);
