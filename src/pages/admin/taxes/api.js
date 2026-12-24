import api from '../../../services/api';

/**
 * Every Taxes call in one place.
 *
 * Two envelope shapes exist behind this module and callers should not have to know which
 * is which. `/v1/taxes/*` is ApiResponse-wrapped (`{success, message, data}`) and reports a
 * rejection in `message`; the older `/settings/pt-slabs` pair returns bare bodies and
 * reports rejections under `error`. `unwrap` and `errorMessage` normalise both.
 */
const unwrap = (res) => (res.data && 'data' in res.data ? res.data.data : res.data);

/**
 * The server's own words, verbatim.
 *
 * A rejected slab ladder comes back as 422 with a message naming the offending slab
 * ("Tax slab overlap detected — a slab ends at 400000 but the next starts at 300000"), and
 * a closed year as 409 with the periods already paid. Those messages are the entire value
 * of the response — replacing them with a generic "save failed" is what made QA bug
 * TAX-003 hard to act on. Only fall back to a generic string when the server said nothing.
 */
export const errorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
    const body = err?.response?.data;
    return body?.message || body?.error || err?.message || fallback;
};

/** True when the server refused because the financial year is closed, not because of input. */
export const isYearLocked = (err) => err?.response?.status === 409;

const fy = (financialYear) => (financialYear ? { financialYear } : {});

export const getOverview = (financialYear) =>
    api.get('/v1/taxes/overview', { params: fy(financialYear) }).then(unwrap);

export const getIncomeTax = (regime, financialYear) =>
    api.get('/v1/taxes/income-tax', { params: { regime, ...fy(financialYear) } }).then(unwrap);

/**
 * `ack` = the admin has confirmed they are changing a financial year that has already been
 * paid. The server refuses such a change with 409 unless it is set, so this flag is only
 * ever passed after the user answers the confirmation dialog — never defaulted to true.
 */
const ackParam = (ack) => (ack ? { acknowledgePaidYear: true } : {});

export const saveIncomeTaxSlabs = (regime, financialYear, slabs, ack = false) =>
    api.put('/v1/taxes/income-tax/slabs', slabs,
            { params: { regime, ...fy(financialYear), ...ackParam(ack) } })
       .then(unwrap);

export const saveIncomeTaxConfig = (regime, financialYear, config, ack = false) =>
    api.put('/v1/taxes/income-tax/config', config,
            { params: { regime, ...fy(financialYear), ...ackParam(ack) } })
       .then(unwrap);

export const setDefaultRegime = (regime, financialYear, ack = false) =>
    api.post('/v1/taxes/income-tax/default-regime', null,
             { params: { regime, ...fy(financialYear), ...ackParam(ack) } })
       .then(r => r.data);

export const getDeductions = (financialYear) =>
    api.get('/v1/taxes/deductions', { params: fy(financialYear) }).then(unwrap);

export const saveDeductions = (financialYear, deductions, ack = false) =>
    api.put('/v1/taxes/deductions', deductions,
            { params: { ...fy(financialYear), ...ackParam(ack) } }).then(unwrap);

export const getProfessionalTax = (financialYear) =>
    api.get('/v1/taxes/professional-tax', { params: fy(financialYear) }).then(unwrap);

export const saveProfessionalTaxSlabs = (financialYear, slabs, ack = false) =>
    api.put('/v1/taxes/professional-tax/slabs', slabs,
            { params: { ...fy(financialYear), ...ackParam(ack) } }).then(unwrap);

export const getHistory = () => api.get('/v1/taxes/history').then(unwrap);

/**
 * The TDS estimate, from the payroll engine.
 *
 * Deliberately the same endpoint payroll itself computes through. This page used to
 * implement the slab ladder a second time in JavaScript and the copy drifted — it applied
 * the §87A rebate against gross income with no marginal relief where the engine uses
 * taxable income with relief, so between roughly ₹12L and ₹14L the page confidently showed
 * a figure up to ₹62,400 away from what payroll would actually deduct.
 */
export const estimateTds = (regime, annualGross, extra = {}) =>
    api.post('/tax-declaration/calculate', { regime, annualGross, ...extra }).then(r => r.data);
