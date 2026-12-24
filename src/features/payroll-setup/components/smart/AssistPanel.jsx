import React, { useState } from 'react';
import { Bot, Send } from 'lucide-react';
import api from '../../api/client';
import { AI_ASSIST_ENABLED } from '../../config/constants';

/**
 * Optional AI-assist (spec §10.6). Hidden unless VITE_PAYROLL_SETUP_AI_ASSIST=true.
 * v1 returns deterministic mock answers; read-only, never triggers execution.
 */
export default function AssistPanel({ context }) {
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!AI_ASSIST_ENABLED) return null;

  const ask = async (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await api.explainAssist({ question: q, context });
      setAnswer(r.answer);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
      <div className="mb-2 flex items-center gap-2">
        <Bot size={16} className="text-indigo-600" />
        <h4 className="text-sm font-bold text-slate-800">Ask about this payroll</h4>
        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-600">beta</span>
      </div>
      <form onSubmit={ask} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. Why is EMP005's net lower?"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        />
        <button type="submit" disabled={busy} className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
          <Send size={14} /> Ask
        </button>
      </form>
      {answer && <p className="mt-3 rounded-lg bg-white p-3 text-sm text-slate-700">{answer}</p>}
    </div>
  );
}
