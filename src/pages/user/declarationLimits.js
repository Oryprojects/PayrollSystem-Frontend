import { formatINR } from '../../utils/formatINR';

// The amount boxes the Tax Declaration shows under each regime, in page order. The server checks exactly these (and no
// others), with the same wording, so what the page flags is what a save would be refused for.
export const AMOUNT_BOXES = {
    OLD_REGIME: [
        { name: 'section80c', label: 'Section 80C' },
        { name: 'section80d', label: 'Section 80D (health insurance)' },
        { name: 'hraRentPaid', label: 'Monthly rent paid' },
        { name: 'nps80ccd', label: 'NPS - Section 80CCD(1B)' },
        { name: 'homeLoanInterest24b', label: 'Home loan interest - 24(b)' },
        { name: 'section80e', label: 'Education loan interest - 80E' },
        { name: 'otherDeductions', label: 'Other deductions' },
    ],
    NEW_REGIME: [
        { name: 'employerNps80ccd2', label: 'Employer NPS contribution - 80CCD(2)' },
    ],
};

/** An amount for a sentence: Indian grouping, whole rupees unless there are paise. */
export function rupees(n) {
    return formatINR(n, { paise: !Number.isInteger(n) });
}

/** The text a box carries after its label: ", max ₹1,50,000", or nothing when it has no (known) limit. */
export function maxText(limit) {
    return limit == null ? '' : `, max ${rupees(limit)}`;
}

/**
 * What is wrong with the amounts in the form, as { boxName: sentence } - empty when all is well. Only the boxes of the regime
 * the employee is on count (the others are not shown and the tax ignores them). A box is wrong when it is negative or above
 * its ceiling; `limits` maps a box name to its ceiling (null = none), or is null while the limits are still being fetched, in
 * which case only negatives can be told. `salaryBased` names the boxes whose ceiling is the employee's own salary rather than a
 * tax limit - 'MONTHLY' (rent) or 'YEARLY' (80E, other deductions) - and only changes the wording. The server applies the same
 * rule on save, so this is a courtesy, not the gate.
 */
export function amountErrors(form, regime, limits, salaryBased = {}) {
    const errors = {};
    for (const { name, label } of AMOUNT_BOXES[regime] || []) {
        const entered = parseFloat(form[name]) || 0;
        const ceiling = limits ? limits[name] : null;
        if (entered < 0) {
            errors[name] = `${label}: Investment amount cannot be negative - you entered ${rupees(entered)}.`;
        } else if (ceiling != null && entered > ceiling) {
            const basis = salaryBased ? salaryBased[name] : null;
            errors[name] = basis === 'MONTHLY'
                ? `${label} cannot be more than your monthly salary of ${rupees(ceiling)} - you entered ${rupees(entered)}. Enter one month's rent.`
                : basis === 'YEARLY'
                    ? `${label} cannot be more than your yearly salary of ${rupees(ceiling)} - you entered ${rupees(entered)}.`
                    : `${label} can be at most ${rupees(ceiling)} - you entered ${rupees(entered)}.`;
        }
    }
    return errors;
}
