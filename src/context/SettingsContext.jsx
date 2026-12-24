import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import api from '../services/api';

/**
 * Global, app-wide settings store (the single source of truth for company identity
 * and display formats). Reads the public, non-sensitive branding endpoint so EVERY
 * role — and even the login page — can consume it. Admin edits in the Settings page
 * call refresh()/applyCompanyName() so consumers update live, no reload.
 */

const DEFAULTS = {
  companyName: 'Ory Folks',
  legalName: 'Ory Folks',
  currencyCode: 'INR',
  currencySymbol: '₹',
  dateFormat: 'dd MMM yyyy',
  locale: 'en-IN',
  city: 'Nellore',
  stateName: 'Andhra Pradesh',
  country: 'India',
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULTS);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get('/settings/public');
      if (res?.data) setSettings((prev) => ({ ...prev, ...res.data }));
    } catch {
      // Keep defaults — endpoint may be unavailable (e.g. backend not yet restarted).
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Keep the browser tab title in sync with the company identity.
  useEffect(() => {
    document.title = `OFPS — ${settings.companyName} Payroll`;
  }, [settings.companyName]);

  const value = useMemo(() => {
    const symbol = settings.currencySymbol || '₹';
    const locale = settings.locale || 'en-IN';
    return {
      ...settings,
      settings,
      refresh,
      // Instant optimistic update (used right after an admin saves the General tab).
      applyCompanyName: (name) => setSettings((p) => ({ ...p, companyName: name || p.companyName })),
      formatMoney: (n, opts = {}) => {
        const num = Number(n);
        if (n == null || Number.isNaN(num)) return '—';
        const digits = opts.paise ? 2 : 0;
        return symbol + new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(num);
      },
      formatDate: (d) => {
        if (!d) return '—';
        try {
          return new Date(d).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
        } catch {
          return '—';
        }
      },
    };
  }, [settings, refresh]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within a SettingsProvider');
  return ctx;
}
