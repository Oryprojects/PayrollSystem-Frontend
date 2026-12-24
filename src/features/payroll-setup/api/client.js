/**
 * The swappable API seam (spec §3.4). Defaults to the REAL backend (realApi);
 * set VITE_PAYROLL_SETUP_USE_MOCK=true to force the deterministic offline mock
 * (used by tests/demos with no backend).
 */
import mockApi from './mockApi';
import realApi from './realApi';
import { USE_MOCK } from '../config/constants';

const client = USE_MOCK ? mockApi : realApi;

export default client;
