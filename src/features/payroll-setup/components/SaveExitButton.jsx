import React from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { LogOut } from 'lucide-react';
import { useWizard } from '../state/WizardContext';

/** Persists the draft (already mirrored to localStorage) and exits (spec §6). */
export default function SaveExitButton() {
  const navigate = useNavigate();
  const { logActivity } = useWizard();

  const handle = () => {
    logActivity('Saved progress and exited');
    toast.success('Progress saved — resume anytime', {
      description: 'Your draft is kept on this device.',
    });
    navigate('/admin');
  };

  return (
    <button
      type="button"
      onClick={handle}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      <LogOut size={15} /> Save &amp; Exit
    </button>
  );
}
