/** Ordered step metadata for the stepper and the wizard switch. */
import {
  Home, PlugZap, RefreshCw, ArrowLeftRight, Settings2,
  ClipboardCheck, FlaskConical, ShieldCheck, PartyPopper,
} from 'lucide-react';

export const STEPS = [
  { id: 1, key: 'welcome',  title: 'Welcome',       short: 'Welcome', icon: Home },
  { id: 2, key: 'hrms',     title: 'HRMS Setup',    short: 'HRMS',    icon: PlugZap },
  { id: 3, key: 'sync',     title: 'Data Sync',     short: 'Sync',    icon: RefreshCw },
  { id: 4, key: 'mapping',  title: 'Data Mapping',  short: 'Mapping', icon: ArrowLeftRight },
  { id: 5, key: 'config',   title: 'Configuration', short: 'Config',  icon: Settings2 },
  { id: 6, key: 'review',   title: 'Review',        short: 'Review',  icon: ClipboardCheck },
  { id: 7, key: 'dryRun',   title: 'Dry Run',       short: 'Dry Run', icon: FlaskConical },
  { id: 8, key: 'confirm',  title: 'Confirmation',  short: 'Confirm', icon: ShieldCheck },
  { id: 9, key: 'complete', title: 'Completion',    short: 'Done',    icon: PartyPopper },
];

export const stepById = (id) => STEPS.find((s) => s.id === id);
