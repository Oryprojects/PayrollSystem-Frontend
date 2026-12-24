import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Building2, Calculator, Calendar, Scale, Link2, Shield, Layers, FileText,
  Save, AlertCircle, Undo2, ChevronRight, Settings2, Lock, Pencil, X,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { firstSettingsError } from './settings/validators';

import GeneralTab        from './settings/tabs/GeneralTab';
import PayrollTab        from './settings/tabs/PayrollTab';
import AttendanceTab     from './settings/tabs/AttendanceTab';
import StatutoryTab      from './settings/tabs/StatutoryTab';
import IntegrationsTab   from './settings/tabs/IntegrationsTab';
import SecurityTab       from './settings/tabs/SecurityTab';
import SalaryStructureTab  from './settings/tabs/SalaryStructureTab';
import PayslipDesignTab   from './settings/tabs/PayslipDesignTab';
import EmailsTab          from './settings/tabs/EmailsTab';

import styles from './Settings.module.css';

const TABS = [
  { id: 'general',          label: 'General',          icon: Building2,  description: 'Company profile & branding'          },
  { id: 'payroll',          label: 'Payroll',           icon: Calculator, description: 'Salary structure & processing'        },
  { id: 'attendance',       label: 'Attendance',        icon: Calendar,   description: 'Work hours, leave & holidays'         },
  { id: 'statutory',        label: 'Statutory',         icon: Scale,      description: 'Net pay formula, PF, ESI, PT, TDS & LOP' },
  { id: 'integrations',     label: 'Integrations',      icon: Link2,      description: 'HRMS API, email & external services'  },
  { id: 'emails',           label: 'E-mails',           icon: FileText,   description: 'Wording of the e-mails sent to people'    },
  { id: 'security',         label: 'Security',          icon: Shield,     description: 'Auth, audit logs & access control'    },
  { id: 'salary-structure', label: 'Salary Structure',  icon: Layers,     description: 'Components, PT slabs & CTC breakdown' },
  { id: 'payslip-design',   label: 'Payslip Design',    icon: FileText,   description: 'Preview payslip template with your company branding' },
];

const TAB_COMPONENTS = {
  general:          GeneralTab,
  payroll:          PayrollTab,
  attendance:       AttendanceTab,
  statutory:        StatutoryTab,
  integrations:     IntegrationsTab,
  emails:           EmailsTab,
  security:         SecurityTab,
  'salary-structure': SalaryStructureTab,
  'payslip-design':   PayslipDesignTab,
};

export default function Settings() {
  const { user } = useAuth();
  const { refresh: refreshGlobalSettings, applyCompanyName } = useSettings();
  const isReadOnly = !user || user.role?.toLowerCase() !== 'admin';

  const [activeTab,          setActiveTab]          = useState('general');
  const [settings,           setSettings]           = useState(null);
  const [originalSettings,   setOriginalSettings]   = useState(null);
  const [isLoading,          setIsLoading]          = useState(true);
  // The pay cycle choice and its dates: its own endpoint, saved only when it was changed here.
  const [payCycle,           setPayCycle]           = useState(null);
  const [isSaving,           setIsSaving]           = useState(false);
  const [hasUnsavedChanges,  setHasUnsavedChanges]  = useState(false);
  const [dirtyFields,        setDirtyFields]        = useState(new Set());
  const [accessDenied,       setAccessDenied]       = useState(false);
  // Edit-mode guard — fields are read-only until the admin explicitly clicks Edit
  const [isEditMode,         setIsEditMode]         = useState(false);

  useEffect(() => { loadSettings(); }, []);

  const loadSettings = async () => {
    setIsLoading(true);
    setAccessDenied(false);
    try {
      const res = await api.get('/settings');
      const data = res.data || {};
      if (!data.address) data.address = 'D.No 25/11/123, Savithri Nagar 3rd Street';
      if (!data.addressLine2) data.addressLine2 = 'Vedayapalem';
      try {
        const cycle = (await api.get('/settings/pay-cycle')).data;
        setPayCycle(cycle?.options ? cycle : null);
        if (cycle?.options) data.payCycleRule = cycle.rule;
      } catch {
        setPayCycle(null); // the two cycle lists stay locked rather than show a guess
      }
      setSettings(data);
      setOriginalSettings(JSON.parse(JSON.stringify(data)));
    } catch (err) {
      if (err?.response?.status === 403) {
        // Company settings are admin-managed; HR (and other roles) get a clean
        // view-only notice instead of an error.
        setAccessDenied(true);
      } else {
        toast.error('Failed to load settings. Check backend connection.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (section, field, value) => {
    if (isReadOnly) return;
    setSettings(prev => {
      const updated = { ...prev, [field]: value };
      const fieldKey = `${section}.${field}`;
      if (originalSettings && JSON.stringify(value) !== JSON.stringify(originalSettings[field])) {
        setDirtyFields(p => new Set([...p, fieldKey]));
      } else {
        setDirtyFields(p => { const n = new Set(p); n.delete(fieldKey); return n; });
      }
      setHasUnsavedChanges(true);
      return updated;
    });
  };

  const handleSaveAll = async () => {
    // Format gate (SET-002): block the save client-side with the exact reason.
    // The server enforces the same rules and answers 400 if this is bypassed.
    const violation = firstSettingsError(settings);
    if (violation) {
      toast.error(violation);
      return;
    }
    setIsSaving(true);
    try {
      const { payCycleRule, ...rest } = settings;
      await api.put('/settings', rest);
      if (payCycleRule && payCycleRule !== originalSettings?.payCycleRule) {
        setPayCycle((await api.put('/settings/pay-cycle', { rule: payCycleRule })).data);
      }
      setOriginalSettings(JSON.parse(JSON.stringify(settings)));
      setHasUnsavedChanges(false);
      setDirtyFields(new Set());
      // Propagate to the global store so headers/login/etc. update live (no reload).
      if (settings?.companyName) applyCompanyName(settings.companyName);
      refreshGlobalSettings();
      toast.success('Settings saved successfully.');
      setIsEditMode(false); // return to view-only after successful save
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUndo = () => {
    if (originalSettings) {
      setSettings(JSON.parse(JSON.stringify(originalSettings)));
      setHasUnsavedChanges(false);
      setDirtyFields(new Set());
      toast.info('Changes discarded.');
    }
  };

  const handleCancelEdit = () => {
    handleUndo();
    setIsEditMode(false);
  };

  const activeTabInfo   = TABS.find(t => t.id === activeTab);
  const ActiveComponent = TAB_COMPONENTS[activeTab];

  return (
    <div className={styles.container}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.headerContent}>
          <div className={styles.headerLeft}>
            <div className={styles.breadcrumb}>
              <Settings2 size={14} />
              <ChevronRight size={12} />
              <span>Settings</span>
              <ChevronRight size={12} />
              <span className={styles.breadcrumbActive}>{activeTabInfo?.label}</span>
            </div>
            <h1 className={styles.title}>{activeTabInfo?.label} Settings</h1>
            <p className={styles.titleDesc}>{activeTabInfo?.description}</p>
          </div>
          <div className={styles.headerRight}>
            {/* The E-mails tab saves on its own button, so the page's Edit button would do nothing there. */}
            {activeTab === 'emails' && !hasUnsavedChanges ? null : isReadOnly ? (
              <div style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                background: 'var(--color-surface-sunken)', border: '1px solid var(--color-hairline)',
                borderRadius: '8px', padding: '7px 14px',
                fontSize: '0.82rem', color: 'var(--color-ink-muted)', fontWeight: 600
              }}>
                <Lock size={13} /> View Only
              </div>
            ) : !isEditMode ? (
              /* ── View mode: show Edit button ── */
              <button
                className={styles.editBtn}
                onClick={() => setIsEditMode(true)}
              >
                <Pencil size={15} /> Edit
              </button>
            ) : !hasUnsavedChanges ? (
              /* ── Edit mode, nothing changed yet: just let them exit edit mode. ── */
              <button className={styles.undoBtn} onClick={handleCancelEdit}>
                <X size={15} /> Cancel
              </button>
            ) : (
              /* ── Edit mode with unsaved changes: Cancel + Save live here, once —
                 a second copy used to float at the bottom of the page too. ── */
              <>
                <span className={styles.unsavedBadge}>
                  <AlertCircle size={14} />
                  {dirtyFields.size} unsaved change{dirtyFields.size !== 1 ? 's' : ''}
                </span>
                <button className={styles.undoBtn} onClick={handleCancelEdit}>
                  <X size={15} /> Cancel
                </button>
                <button className={styles.saveBtn} onClick={handleSaveAll} disabled={isSaving}>
                  <Save size={15} /> {isSaving ? 'Saving…' : 'Save Changes'}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Tab Navigation */}
      <nav className={styles.tabsWrap}>
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const hasDirty = Array.from(dirtyFields).some(f => f.startsWith(tab.id));
          return (
            <button
              key={tab.id}
              className={`${styles.tab} ${isActive ? styles.activeTab : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className={styles.tabIconWrap}>
                <Icon size={17} />
                {hasDirty && <span className={styles.dirtyDot} />}
              </span>
              <span className={styles.tabLabel}>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className={styles.main}>
        {isReadOnly && !isLoading && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '10px',
            background: 'var(--color-warning-light)', border: '1px solid var(--color-warning-border)',
            borderRadius: '10px', padding: '12px 18px', marginBottom: '20px',
            fontSize: '0.85rem', color: 'var(--color-warning-text)'
          }}>
            <Lock size={15} />
            <strong>View-only mode.</strong>&nbsp;Company settings can only be edited by administrators.
          </div>
        )}

        {isLoading ? (
          <div className={styles.skeletonWrap}>
            {[1, 2, 3].map(i => (
              <div key={i} className={styles.skeletonCard}>
                <div className={styles.skelHead} />
                <div className={styles.skelLine} style={{ width: '70%' }} />
                <div className={styles.skelLine} style={{ width: '50%' }} />
                <div className={styles.skelLine} style={{ width: '60%' }} />
              </div>
            ))}
          </div>
        ) : settings ? (
          // `mode="wait"` previously left the tab switch stuck on whichever
          // component rendered first — its exit animation never resolved
          // (framer-motion 12 + React 19), so every tab after the first kept
          // showing General's content while the header/active-pill still
          // correctly tracked activeTab. Keying the div and dropping "wait"
          // still gets a fade without depending on an exit callback firing.
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15 }}
          >
            {ActiveComponent && (
              <ActiveComponent
                settings={settings}
                savedSettings={originalSettings}
                payCycle={payCycle}
                onChange={handleChange}
                dirtyFields={dirtyFields}
                readOnly={isReadOnly || !isEditMode}
              />
            )}
          </motion.div>
        ) : (
          accessDenied ? (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              textAlign: 'center', padding: '64px 24px', gap: 14,
            }}>
              <div style={{
                width: 64, height: 64, borderRadius: 18, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'linear-gradient(135deg,var(--color-primary),var(--color-brand-amber))', color: '#fff',
              }}>
                <AlertCircle size={28} />
              </div>
              <h2 style={{ margin: 0, fontFamily: "'Space Grotesk', sans-serif", color: 'var(--color-ink)', fontSize: '1.25rem' }}>
                Company settings are admin-managed
              </h2>
              <p style={{ margin: 0, color: 'var(--color-ink-muted)', maxWidth: 460, fontSize: '0.9rem' }}>
                Your HR role has <strong>view-only</strong> access to operational settings (attendance,
                salary structure, PT slabs). Company profile, statutory IDs, SMTP, and security are
                editable by Administrators only.
              </p>
            </div>
          ) : (
            <div className={styles.errorState}>
              <AlertCircle size={20} />
              <p>Could not load settings. <button onClick={loadSettings}>Retry</button></p>
            </div>
          )
        )}
      </main>
    </div>
  );
}
