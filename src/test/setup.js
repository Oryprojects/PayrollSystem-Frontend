import '@testing-library/jest-dom';
import { beforeEach } from 'vitest';

// A sign-in is kept per browser TAB (sessionStorage; see services/signIn.js). Every test starts as a fresh tab, so a
// sign-in left behind by an earlier test cannot carry over.
beforeEach(() => {
  try { sessionStorage.clear(); } catch { /* storage not available */ }
});

// jsdom doesn't implement matchMedia; some components query prefers-reduced-motion.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
}

// Node 22 experimental localStorage or jsdom missing storage polyfill
class StorageMock {
  constructor() {
    this.store = {};
  }
  clear() {
    this.store = {};
  }
  getItem(key) {
    return this.store[key] !== undefined ? this.store[key] : null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  get length() {
    return Object.keys(this.store).length;
  }
  key(index) {
    return Object.keys(this.store)[index] || null;
  }
}

if (!globalThis.localStorage || typeof globalThis.localStorage.getItem !== 'function') {
  const mockStorage = new StorageMock();
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    writable: true,
    configurable: true,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', {
      value: mockStorage,
      writable: true,
      configurable: true,
    });
  }
}

if (!globalThis.sessionStorage || typeof globalThis.sessionStorage.getItem !== 'function') {
  const mockSession = new StorageMock();
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: mockSession,
    writable: true,
    configurable: true,
  });
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'sessionStorage', {
      value: mockSession,
      writable: true,
      configurable: true,
    });
  }
}
