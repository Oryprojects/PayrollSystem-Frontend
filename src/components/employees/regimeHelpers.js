import { formatDateTimeIST } from '../../utils/dateTime';

// Helpers for showing an employee's tax regime switches (see RegimeHistory.jsx). Kept apart from the component so
// the component file only exports a component.

export const regimeWord = (r) => (r === 'OLD_REGIME' ? 'Old Regime' : 'New Regime');

export const SOURCE_LABEL = {
  REQUEST_APPROVED: 'Request approved by HR',
  HR_OVERRIDE: 'Changed directly by HR/Admin',
};

/**
 * When the current regime took effect ("08 Oct 2026, 05:44 pm IST"), or '' when no switch is on record - or when the newest
 * switch is not the regime in effect (the employee record was changed some other way), because then it would say a date the
 * regime did not start on. Pass the regime in effect as `regime`.
 */
export const regimeSince = (history, regime) => {
  if (!Array.isArray(history) || history.length === 0) return '';
  if (regime && history[0].toRegime !== regime) return '';
  return formatDateTimeIST(history[0].changedAt);
};

/**
 * The line shown under the regime: since when it applies, what to say when there is no switch on record (`noneText`), or - when
 * the newest recorded switch is not the regime in effect - that the record and the history disagree, so nobody is told a
 * date that is not true.
 */
export const regimeSinceLine = (history, regime, noneText) => {
  if (!Array.isArray(history) || history.length === 0) return noneText;
  const since = regimeSince(history, regime);
  if (since) return `In effect since ${since}`;
  return `The latest recorded switch (${formatDateTimeIST(history[0].changedAt)}, to the ${regimeWord(history[0].toRegime)}) `
    + 'is not the regime in effect now - please check with HR.';
};
